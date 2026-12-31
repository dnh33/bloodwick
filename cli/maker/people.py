"""People and creatures for orc make: a body with a skeleton, how far each joint goes, and poses, inside from the start.
A script says `from kit import *` and has human(), skeleton(), act(), wear() and hair(). In here x is the body's left, y up and
z ahead, as in the file of a figure; a script sees the kit's own axes. form.glb holds the forms: THIRD-PARTY-NOTICES.md."""
import json, math, os, struct
import numpy as np

NOW = {}                 # the one body that the script has made: its joints, skin and axes
_FORM = {}
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')
BACK, NECK = ('spine', 'spine.1', 'spine.2', 'chest'), ('neck', 'neck.1', 'head')


# ---------- small maths: turns are 3x3, in degrees
def _unit(a): return a/max(float(np.linalg.norm(a)), 1e-12)
def _about(v):
    """the turn about v by as many degrees as v is long"""
    a = np.asarray(v, 'f8'); w = np.linalg.norm(a); x, y, z = a/w if w > 1e-9 else (0., 0., 0.); w = math.radians(w); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3)+math.sin(w)*K+(1-math.cos(w))*(K @ K)
def _to(a, b):
    """the shortest turn that brings a to b"""
    a, b = _unit(a), _unit(b); x = np.cross(a, b); s = np.linalg.norm(x); return _about(x/max(s, 1e-12)*math.degrees(math.atan2(s, a @ b)))
def _round(a, b, x):
    """by how many degrees about x a comes to b"""
    a, b = a-x*(a @ x), b-x*(b @ x); return math.degrees(math.atan2(np.cross(a, b) @ x, a @ b))
def _quat(R):
    w = [1+R[0, 0]+R[1, 1]+R[2, 2], 1+R[0, 0]-R[1, 1]-R[2, 2], 1-R[0, 0]+R[1, 1]-R[2, 2], 1-R[0, 0]-R[1, 1]+R[2, 2]]; k = int(np.argmax(w))
    a, b, c = R[2, 1]-R[1, 2], R[0, 2]-R[2, 0], R[1, 0]-R[0, 1]; p, q, r = R[0, 1]+R[1, 0], R[0, 2]+R[2, 0], R[1, 2]+R[2, 1]
    v = np.array([[a, b, c, w[0]], [w[1], p, q, a], [p, w[2], r, b], [q, r, w[3], c]][k]); return v/np.linalg.norm(v)
def _twist(R, axis):
    """how many degrees of a turn go about this axis"""
    q = _quat(R); return (math.degrees(2*math.atan2(q[:3] @ axis, q[3]))+180) % 360-180
def _frame(d, x): x = _unit(x-d*(x @ d)); return np.stack([d, x, np.cross(d, x)], 1)
def _soft(x, a, b): x = np.clip((x-a)/(b-a), 0, 1); return x*x*(3-2*x)
def _kit(P): P = np.asarray(P, 'f8'); return np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1)
def _own(P): P = np.asarray(P, 'f8'); return np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1)


# ---------- the forms
def _form():
    if _FORM: return _FORM
    b = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'form.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); at = 28+n; a = {}
    for c in j['accessors']:
        v = j['bufferViews'][c['bufferView']]; many = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[c['type']]; x = np.frombuffer(b, {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2'}[c['componentType']], c['count']*many, at+v['byteOffset']); a[c['name']] = x.reshape(-1, many) if many > 1 else x
    e = j['extras']; f = a['faces'].astype('i8'); three = f[:, 3] == f[:, 0]; n0 = len(a['joints']); s = np.sort(np.stack([f, np.roll(f, -1, 1)], -1), -1); k = s[..., 0]*n0+s[..., 1]; real = np.ones(f.shape, bool); real[three, 3] = False
    edges = np.unique(k[real]); mid = np.searchsorted(edges, k)+n0; one = np.arange(len(f))+n0+len(edges); q = [np.stack([f[:, c], mid[:, c], one, mid[:, (c+3) % 4 if c else 3]], 1)[real[:, c]] for c in range(4)]
    q[0][three, 3] = mid[three, 2]
    _FORM.update(names=e['names'], up=e['up'], man=a['man']*e['step']/100, woman=a['woman']*e['step']/100, places=(np.array(e['man'])/100, np.array(e['woman'])/100), quads=np.concatenate(q), lash=e['lash'], eye=[x/100 for x in e['eye']],
                 corner=f, three=three, ends=np.stack([edges//n0, edges % n0], 1), few=n0, head=a['head'].astype('i8'), shapes=a['shapes'].reshape(-1, len(a['head']), 3)*np.array(e['shape'])[:, None, None]/100)
    w = np.zeros((n0, len(e['names']))); np.add.at(w, (np.arange(n0)[:, None], np.c_[a['joints'], a['joints more']]), np.c_[a['weights'], a['weights more']]/255.); w = _finer(w); _FORM['marks'] = {}
    # on the middle line of the belly the legs pull a third as much as two fingers beside it, and a sharp ridge would stand there when he sits
    P, J = _FORM['man'], dict(zip(e['names'], _FORM['places'][0])); near = _soft(-np.abs(P[:, 0]), -.07, -.035)*_soft(P[:, 1], J['hip.L'][1]-.05, J['hip.L'][1])*_soft(-P[:, 1], -J['spine.1'][1]-.05, -J['spine.1'][1]); on = near > 0
    F = _tri(_FORM['quads']); on = on | _near_rim(1.-on, _beside(F, len(P)), 1); i = np.where(on)[0]; to = np.full(len(P), -1); to[i] = np.arange(len(i)); F = to[F]; w[i] = _even(w[i], _beside(F[(F >= 0).all(1)], len(i)), 12, near[i]); _FORM['weights'] = w
    for m in ('scalp', 'beard', 'lip', 'brow', 'nail'): x = np.zeros(len(a['man'])); x[a[m+' at']] = a[m]/255; _FORM['marks'][m] = x
    return _FORM
def _finer(x):
    """from the coarse corners to all: each edge and face has a corner in its middle"""
    F = _FORM; f = x[F['corner']]; m = f.mean(1); m[F['three']] = f[F['three'], :3].mean(1); return np.concatenate([x, x[F['ends']].mean(1), m])
def _tri(q): return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
def _laid(F): t = _tri(F['corner']); return t[t[:, 0] != t[:, 2]]
def _beside(F, n): e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); k = np.unique(np.sort(e, 1) @ (n, 1)); a, b = k//n, k % n; return np.r_[a, b], np.r_[b, a]
def _even(x, pairs, rounds, much=1.):
    a, b = pairs; many = np.maximum(np.bincount(a, minlength=len(x)), 1); flat = x.reshape(len(x), -1)
    for _ in range(rounds): m = np.stack([np.bincount(a, flat[b, k], len(x)) for k in range(flat.shape[1])], 1)/many[:, None]; flat = flat+(m-flat)*np.reshape(much, (-1, 1))
    return flat.reshape(x.shape)


# ---------- the skeleton: which way each joint goes, and how far
def _side(n): return n[:-2] if n.endswith(('.L', '.R')) else n
_SOME = {'hips': ((-90, 90), (-180, 180), (-90, 90)), 'spine': ((-8, 20), (-9, 9), (-9, 9)), 'spine.1': ((-8, 20), (-9, 9), (-9, 9)), 'spine.2': ((-8, 18), (-11, 11), (-8, 8)), 'chest': ((-8, 14), (-12, 12), (-7, 7)),
         'neck': ((-15, 18), (-22, 22), (-12, 12)), 'neck.1': ((-15, 16), (-24, 24), (-12, 12)), 'head': ((-25, 18), (-32, 32), (-14, 14)), 'jaw': ((0, 24), (-6, 6), (0, 0)), 'eye': ((-28, 32), (-38, 38), (0, 0)), 'lid': ((-10, 58), (0, 0), (0, 0)),
         'collar': ((-8, 32), (-18, 22), (-5, 5)), 'shoulder': ((-50, 175), (-75, 80), (-25, 175)), 'elbow': ((0, 142), (-80, 80), (0, 0)), 'hand': ((-65, 72), (0, 0), (-30, 18)),
         'thumb': ((-15, 30), (0, 0), (-20, 25)), 'thumb.mid': ((-5, 50), (0, 0), (0, 0)), 'thumb.tip': ((-15, 70), (0, 0), (0, 0)), 'hip': ((-22, 118), (-40, 42), (-22, 45)), 'knee': ((0, 142), (0, 0), (0, 0)), 'foot': ((-45, 22), (-10, 10), (-15, 25)), 'toes': ((-35, 55), (0, 0), (0, 0))}
LIMITS = dict(_SOME)     # degrees: bending, turning about its own length, tipping to the side
for _f in FINGERS[1:]: LIMITS.update({_f: ((-20, 85), (0, 0), (-12, 14)), _f+'.mid': ((0, 100), (0, 0), (0, 0)), _f+'.tip': ((-5, 70), (0, 0), (0, 0))})
_THIN = {'hips': .15, 'spine': .13, 'spine.1': .13, 'spine.2': .14, 'chest': .15, 'neck': .06, 'neck.1': .06, 'head': .10, 'jaw': .05, 'eye': .012, 'lid': .012, 'collar': .07, 'shoulder': .055, 'elbow': .042, 'hand': .035, 'thumb': .013, 'hip': .085, 'knee': .058, 'foot': .04, 'toes': .03}
def _twists(): return {f'{a}{t}.{s}': (f'{m}.{s}', f'{a}.{s}', f'{b}.{s}', k) for s in 'LR' for a, b, m, k0, k1 in (('shoulder', 'elbow', 'shoulder', -.85, -.45), ('elbow', 'hand', 'hand', .45, .85), ('hip', 'knee', 'hip', -.85, -.45)) for t, k in (('.twist', k0), ('.twist1', k1))}

def _axes(J, whole=None):
    """for each joint: the axes about which it bends, turns and tips, in the body as it is built, and the turn that brings it into the straight stand"""
    x, y, z = np.eye(3); out, W = {}, {}; I = np.eye(3)
    for n in J:
        k, g = _side(n), 1 if n.endswith('.L') else -1; at = lambda q: (whole or J)[f'{q}.{n[-1]}']; C = I; up = NOW['up'][n]; Wp = W.get(up, I)
        if k == 'collar': a = (g*z, -g*y, x)
        elif k in ('shoulder', 'elbow', 'hand') or k.split('.')[0] in FINGERS or k.split('.')[0] in ('shoulder', 'elbow') or k == 'hand':
            u, f = _unit(at('elbow')-at('shoulder')), _unit(at('hand')-at('elbow')); h = np.cross(u, f); h = _unit(h) if np.linalg.norm(h) > .05 else _unit(np.cross(u, z))
            if all(f'{q}.{n[-1]}' in (whole or J) for q in ('index', 'pinky', 'middle', 'thumb.tip')): pal = np.cross(_unit(at('pinky')-at('index')), _unit(at('middle')-at('hand'))); pal = _unit(pal*(np.sign((at('thumb.tip')-(at('index')+at('hand'))/2) @ pal) or 1)); thumb = _unit(at('index')-at('pinky'))
            else: pal = _unit(np.cross(f, z)*g); thumb = z
            if k == 'shoulder': C = _to(u, -y); C = _about(y*_round(C @ h, -x, y)*.8) @ C; a = (-x, -g*u, g*z)
            elif k == 'elbow': C = _about(h*_round(f, u, h)); a = (h, -g*f, np.cross(h, f))
            elif k == 'hand': a = (_unit(np.cross(f, pal)), f, _unit(np.cross(f, thumb)))
            elif k.split('.')[0] in FINGERS:
                f0 = k.split('.')[0]; row = [q for q in (f0, f0+'.mid', f0+'.tip')]; i = row.index(k); d = _unit(at(row[i+1])-at(k) if i < 2 else at(k)-at(row[1])); q = np.cross(d, _unit(at('ring')-at('thumb')) if f0 == 'thumb' else pal); q = _unit(q-d*(q @ d)); s = np.cross(d, -pal if f0 == 'thumb' else thumb if f0 in ('index', 'middle') else -thumb); a = (q, d, _unit(s))
            else: a = (h, u if k.startswith('shoulder') else f, z)
        elif k.split('.')[0] in ('hip', 'knee', 'foot', 'toes'):
            u, s, f = _unit(at('knee')-at('hip')), _unit(at('foot')-at('knee')), _unit((at('toes')-at('foot'))*[1, 0, 1]) if f'toes.{n[-1]}' in (whole or J) else z; h = _unit(np.cross(y, f)); far = _about(y*(g*7-math.degrees(math.atan2(f[0], f[2]))))
            if k == 'hip': C = _to(u, -y); C = _about(y*_round(C @ h, far @ h, y)) @ C; a = (-x, -g*u, g*z)
            elif k == 'knee': C = _about(h*_round(s, u, h)); a = (h, s, np.cross(h, s))
            elif k == 'foot': C = Wp.T @ far; a = (-h, g*y, -g*f)
            else: a = (-h, y, f)
        else: a = (x, y, z)
        W[n] = Wp @ C; out[n] = (*a, C)
    return out

def _solve(pose, J=None):
    """from a pose in degrees to the turn of every joint against the one it hangs on, and where it is: {name: turn}, {name: (turn, place)}, the hips' move"""
    S, J = NOW['axes'], NOW['J']; pose = dict(pose); L, W = {}, {}; move = np.array(pose.pop('move', (0, 0, 0)), 'f8'); reach = {k: pose.pop(k) for k in list(pose) if k.split('.')[0] in ('reach', 'plant')}; first = NOW['names'][0]
    for n in NOW['names']:
        up = NOW['up'][n]; b, t, s, C = S[n]; v = pose.get(n, (0, 0, 0)); side = n[-1]; k = _side(n)
        if k == 'shoulder' and f'collar.{side}' in W and f'reach.{side}' not in reach:
            swing = math.hypot(v[0], v[2]); lift = .3*max(0., swing-35.); up_ = f'collar.{side}'; c = S[up_]; more = _about(c[0]*lift*(1 if v[2] >= 0 else .5)+c[1]*lift*.3*(v[0] > v[2])); L[up_] = L[up_] @ more; R, p = W[NOW['up'][up_]]; W[up_] = (R @ L[up_], W[up_][1]); v = (v[0]*(1-lift/max(swing, 1)), v[1], v[2]*(1-lift/max(swing, 1)))
        turn = v[1]
        if k == 'elbow': turn = 0.
        R = _about(b*v[0]+s*v[2]) @ C @ _about(t*turn)
        if k == 'hand' and f'elbow.{side}' in pose: R = _about(S[f'elbow.{side}'][1]*pose[f'elbow.{side}'][1]) @ R
        Rp, pp = W[up] if up else (np.eye(3), np.zeros(3)); here = Rp @ (J[n]-(J[up] if up else 0))+pp+(move if n == first else 0)
        for word, a, mid, end in (('reach', 'shoulder', 'elbow', 'hand'), ('plant', 'hip', 'knee', 'foot')):
            key = f'{word}.{side}'
            if key not in reach: continue
            goal = reach[key]; A, B, E = (J[f'{q}.{side}'] for q in (a, mid, end))
            if k == a:
                to, pole = np.asarray(goal[0], 'f8'), np.asarray(goal[1], 'f8'); l1, l2 = np.linalg.norm(B-A), np.linalg.norm(E-B); d = to-here; l = float(np.clip(np.linalg.norm(d), abs(l1-l2)*1.02+1e-3, (l1+l2)*.9995)); d = _unit(d); h = _unit(np.cross(pole, d))
                bend = math.degrees(math.acos(np.clip((l1*l1+l*l-l2*l2)/(2*l1*l), -1, 1))); th = _about(-h*bend) @ d; sh = _unit(here+d*l-(here+th*l1)); h0 = S[f'{mid}.{side}'][0]; reach[key+'x'] = (sh, h); R = Rp.T @ _frame(th, h) @ _frame(_unit(B-A), h0).T
            if k == mid: sh, h = reach[key+'x']; R = Rp.T @ _frame(sh, h) @ _frame(_unit(E-B), b).T
            if k == end and word == 'plant' and len(goal) > 2: R = Rp.T @ goal[2]
        L[n] = R; W[n] = (Rp @ R, here)
    for n, (m, a, b, k) in NOW['twists'].items(): L[n] = _about(_unit(J[b]-J[a])*_twist(L[m], _unit(J[b]-J[a]))*k); R, p = W[NOW['up'][n]]; W[n] = (R @ L[n], R @ (J[n]-J[NOW['up'][n]])+p)
    return L, W, move

def _skinned(W, P, w):
    out = np.zeros_like(P)
    for i, n in enumerate(NOW['names']):
        g = np.nonzero(w[:, i])[0]
        if len(g): R, p = W[n]; out[g] += w[g, i, None]*((P[g]-NOW['J'][n]) @ R.T+p)
    return out
def _floor(pose):
    """how far the body has to move up to stand, sit or kneel on the ground with whatever is lowest"""
    if 'few' in NOW: P, w = NOW['few']; return -float(_skinned(_solve(pose)[1], P, w)[:, 1].min())
    W = _solve(pose)[1]; return -min(W[n][1][1]-NOW['thin'][n] for n in W)


# ---------- poses
def blend(*poses):
    """one pose out of several, the later ones over the earlier: names of poses or {joint: degrees}"""
    out = {}
    for p in poses:
        if isinstance(p, str):
            if p not in POSES: raise ValueError(f'there is no pose "{p}". There are: {", ".join(POSES)}')
            p = POSES[p]
        for k, v in p.items():
            if k.split('.')[0] not in ('reach', 'plant'): v = tuple(float(q) for q in v) if isinstance(v, (tuple, list, np.ndarray)) else float(v)
            for q in ([k] if _side(k) != k or k in ('back', 'nod', 'move') or f'{k}.L' not in NOW.get('sides', ()) else [k+'.L', k+'.R']): out[q] = v
    return out
def between(a, b, k):
    """a pose on the way from a to b: k from 0 to 1"""
    a, b = blend(a), blend(b); f = lambda v: np.array(v if np.ndim(v) else (v, 0, 0), 'f8')
    return {q: float(a.get(q, 0)*(1-k)+b.get(q, 0)*k) if q.startswith('grip') else tuple(f(a.get(q, (0, 0, 0)))*(1-k)+f(b.get(q, (0, 0, 0)))*k) for q in {**a, **b}}
def _spread(pose, name, loose):
    """back, nod and grip onto their joints, and every number looked at"""
    out = {}
    def add(k, v): out[k] = tuple(np.add(out.get(k, (0, 0, 0)), v))
    for k, v in pose.items():
        if k == 'move': out[k] = tuple(_own(np.array(v, 'f8'))); continue
        if k.split('.')[0] in ('reach', 'plant'): out[k] = v; continue
        if k.startswith('grip.'):
            if not 0 <= v <= 1: raise ValueError(f'{name}: "{k}" is a number from 0, an open hand, to 1, a fist')
            for f in FINGERS:
                for p, much in (('', 25), ('.mid', 45), ('.tip', 55)) if f == 'thumb' else (('', 78), ('.mid', 98), ('.tip', 62)):
                    if f'{f}{p}.{k[-1]}' in NOW['J']: add(f'{f}{p}.{k[-1]}', (much*v*({'index': .85, 'ring': 1.03, 'pinky': 1.06}.get(f, 1) if v < .8 else 1), 0, 0))
            continue
        v = (v, 0., 0.) if not np.ndim(v) else v
        if k in ('back', 'nod'):
            row = [n for n in (BACK if k == 'back' else NECK) if n in NOW['J']]; share = np.array([[LIMITS[n][a][1] if v[a] > 0 else -LIMITS[n][a][0] for a in range(3)] for n in row], 'f8')
            for n, s in zip(row, share/share.sum(0)): add(n, np.array(v)*s)
            continue
        if k in NOW['gone'] or k+'.L' in NOW['gone']: continue          # skeleton() took it away: poses of people fit what is left
        if k not in NOW['J']: raise ValueError(f'{name}: there is no joint "{k}". There are: back, nod, grip, reach, move, {", ".join(dict.fromkeys(_side(n) for n in NOW["names"] if "twist" not in n))}')
        add(k, v)
    for k, v in out.items():
        far = NOW['limits'].get(k)
        if far and not loose:
            for q, (lo, hi), word in zip(v, far, ('bends', 'turns', 'tips')):
                if not lo-.51 <= q <= hi+.51: raise ValueError(f'{name}: "{k}" {word} {q:.0f} degrees, and it goes from {lo} to {hi}. If this body can do that: human(limits={{"{_side(k)}": (bends, turns, tips)}}), or loose=True here')
    return out
def act(name, seconds, f, ground=False, loose=False):
    """a clip out of poses. f(t), t from 0 to 1, gives a pose. ground=True: whatever is lowest stays on the ground"""
    import kit
    if not NOW: raise ValueError(f'act("{name}"): make the body first, with human() or skeleton()')
    if not float(seconds) > 0: raise ValueError(f'act("{name}") has to last longer than 0 seconds')
    many = 49; turns, moves, lift = {n: [] for n in NOW['names']}, [], None
    for i in range(many):
        p = f(i/(many-1)) if callable(f) else f; p = _spread(blend(p), name, loose)
        if ground: up = _floor(p); p['move'] = tuple(np.add(p.get('move', (0, 0, 0)), (0, up, 0)))
        elif 'move' not in p and not any(k.startswith('plant') for k in p): lift = _floor(p) if lift is None else lift; p['move'] = (0, lift, 0)
        L, _, move = _solve(p); moves.append([float(x) for x in _kit(move)])
        for n in turns: q = _quat(L[n]); turns[n].append([float(x) for x in (-q if turns[n] and np.dot(q, turns[n][-1]) < 0 else q)])
    still = [n for n in turns if all(abs(q[3]) > .9999999 for q in turns[n])]
    kit.CLIPS[str(name)] = dict(seconds=float(seconds), turns={n: r for n, r in turns.items() if n not in still}, moves={NOW['names'][0]: moves}); return name

_wave = lambda t, at=0.: math.sin(2*math.pi*(t+at))
POSES = {
    'Straight': {},
    'Stand': {'shoulder': (-2, -2, 9), 'elbow': (13, -10, 0), 'grip': .2, 'hand': (6, 0, 0), 'back': (2, 0, 0), 'nod': (-1, 0, 0), 'hip': (0, 3, 4), 'foot': (0, 0, 4)},
    'Sit': {'hips': (-6, 0, 0), 'back': (16, 0, 0), 'nod': (-4, 0, 0), 'hip': (82, 6, 8), 'knee': (86, 0, 0), 'foot': (-5, 0, 4), 'shoulder': (-2, -12, 5), 'elbow': (73, -76, 0), 'grip': .12, 'hand': (-17, 0, 7)},
    'Kneel': {'hips': (6, 0, 0), 'back': (10, 0, 0), 'nod': (0, 0, 0), 'hip.L': (101, 4, 6), 'knee.L': (109, 0, 0), 'foot.L': (12, 0, 3), 'hip.R': (4, 0, 4), 'knee.R': (105, 0, 0), 'foot.R': (-24, 0, 0), 'toes.R': (35, 0, 0), 'shoulder.L': (7, -12, 7), 'elbow.L': (77, -80, 0), 'hand.L': (-3, 0, 17), 'grip.L': .14, 'shoulder.R': (0, 0, 14), 'elbow.R': (14, 0, 0), 'grip.R': .08},
    'Reach': {'back': (6, 14, 0), 'nod': (-4, -8, 0), 'shoulder.R': (88, 0, 6), 'collar.R': (4, 12, 0), 'elbow.R': (12, -20, 0), 'grip.R': .06, 'hand.R': (-14, 0, 0), 'shoulder.L': (-12, 0, 10), 'elbow.L': (24, -10, 0), 'grip.L': .24, 'hip': (0, 3, 4), 'foot': (0, 0, 4)},
    'Look': {'back': (0, 16, 0), 'nod': (4, 52, 0), 'eye': (0, 14, 0), 'shoulder': (-2, -2, 9), 'elbow': (13, -10, 0), 'grip': .2, 'hip': (0, 3, 4), 'foot': (0, 0, 4)},
}
def _blink(t, seconds):
    """a face at rest: the lids lie over the upper rim of the iris, and close for a moment every few seconds"""
    shut = max(max(0., 1-abs(t*seconds-at)/.14) for at in (.9, 3.4) if at < seconds-.3 or at == .9); return {f'lid.{s}': (9+47*shut, 0, 0) for s in 'LR'}
def _breath(t): return {'chest': (-.8*(.5-.5*math.cos(2*math.pi*t)), 0, 0), 'spine.2': (-.4*(.5-.5*math.cos(2*math.pi*t)), 0, 0)}
def _sum(pose, more):
    out = dict(pose)
    for k, v in {**{f'lid.{s}': (9, 0, 0) for s in 'LR' if f'lid.{s}' not in pose}, **more}.items():
        if k in NOW['J']: out[k] = tuple(np.add(out.get(k, (0, 0, 0)), v))
    return out

def _walk(pace):
    """a walk whose feet stay where they stand: they are set by the ground and the legs follow. Gives the clip's seconds and f(t)"""
    J, S = NOW['J'], NOW['axes']; long = J['hip.L'][1]-NOW['low']; k = long/.90; T = 1.133*math.sqrt(k); V = pace if pace else 1.28*math.sqrt(k); stay = .62; z0 = (J['foot.L'][2]+J['foot.R'][2])/2-.02*k; front = .5*V*T*stay+.02*k; o = {}
    for s, g in (('L', 1), ('R', -1)):
        f, t = J[f'foot.{s}'], J[f'toes.{s}']; d = _unit((t-f)*[1, 0, 1]); yaw = math.degrees(math.atan2(d[0], d[2])); G = _about(np.array([0, g*7-yaw, 0.])); x = G @ np.cross([0, 1, 0], d); fd = G @ d; h = f[1]-NOW['low']; o[s] = dict(G=G, x=x, high=f[1], heel=-fd*.75*h-np.array([0, h, 0]), ball=fd*(np.linalg.norm((t-f)*[1, 0, 1])+.01*k)-np.array([0, h, 0]))
    curve = lambda p, X, Y: float(np.interp(p, np.linspace(X[0], X[-1], 65), _smooth(X, Y)))
    def place(s, x, z, pitch, about): q = o[s]; P = _about(-q['x']*pitch); c = q[about]; return np.array([x, q['high'], z])+c-P @ c, P @ q['G']
    def foot(s, p):
        p %= 1; x = (1 if s == 'L' else -1)*.046*k
        def ground(q): a = curve(q, (0, .10, .32, .50, .62), (17, 0, 0, -24, -54)); return (*place(s, x, z0+front-V*T*q, a, 'heel' if q < .2 else 'ball'), a)
        if p <= stay: a, G, pitch = ground(p); return a, G, max(0., -pitch)*.93 if p > .3 else 0.
        u, e = (p-stay)/(1-stay), .004; a0, a1 = ground(stay)[0], ground(0)[0]; v0, v1 = (a0-ground(stay-e)[0])/e*(1-stay), (ground(e)[0]-a1)/e*(1-stay); v1 = np.array([0, -.2*k*(1-stay), v1[2]]); pitch = curve(p, (.62, .72, .86, .96, 1.), (-54, -36, 6, 19, 17))
        a = (2*u**3-3*u*u+1)*a0+(u**3-2*u*u+u)*v0+(3*u*u-2*u**3)*a1+(u**3-u*u)*v1; G = place(s, x, 0, pitch, 'heel')[1]
        if .08 < u < .97: a[1] = max(a[1], o[s]['high']+.012*k+.14*k*max(0, math.sin(math.radians(-pitch))))
        return a, G, 50*max(0., 1-u*2.6)
    def f(t):
        w = 2*math.pi*t; yaw, tip = -5*math.cos(w), 2.6*math.sin(w-.25); sw = math.cos(w-.12); p = {'hips': (3, yaw, tip), 'spine': (1.5, -yaw*.5, -tip*.5), 'spine.1': (1, -yaw*.6, -tip*.35), 'spine.2': (.6, -yaw*.6, -tip*.2), 'chest': (.4, -yaw*.95, -tip*.1), 'neck': (-1, yaw*.8, 0), 'neck.1': (-1.5, yaw*.5, 0), 'head': (-2.5+.8*math.cos(2*w), yaw*.4, 0)}
        p = {q: v for q, v in p.items() if q in J}
        for s, g in (('L', 1), ('R', -1)):
            p.update({f'shoulder.{s}': (-1-17*g*sw, 6, 9), f'elbow.{s}': (20-8*g*math.cos(w-.5), -12, 0), f'hand.{s}': (6, 0, 0), f'grip.{s}': .24}); a, G, toe = foot(s, t+(0 if s == 'L' else .5)); p[f'plant.{s}'] = (a, G @ np.array([0, 0, 1.])+np.array([0, .15, 0]), G)
            if f'toes.{s}' in J: p[f'toes.{s}'] = (min(toe, 50), 0, 0)
        p['move'] = tuple(_kit(np.array([.017*math.sin(w-.35), -.026+.015*math.cos(2*(w-2*math.pi*.31)), -.005*math.sin(2*w)])*k)); return p
    return T, f, V
def _smooth(X, Y):
    """a curve through points that never swings over them, at 65 places"""
    X, Y = np.array(X, 'f8'), np.array(Y, 'f8'); h, d = np.diff(X), np.diff(Y)/np.diff(X); m = np.r_[d[0], [0 if a*b <= 0 else 2*a*b/(a+b) for a, b in zip(d, d[1:])], d[-1]]; x = np.linspace(X[0], X[-1], 65); i = np.clip(np.searchsorted(X, x, 'right')-1, 0, len(h)-1); u = (x-X[i])/h[i]
    return (2*u**3-3*u*u+1)*Y[i]+(u**3-2*u*u+u)*h[i]*m[i]+(3*u*u-2*u**3)*Y[i+1]+(u**3-u*u)*h[i]*m[i+1]

def _lap():
    """what lies on top where hands can rest: the skin of hips and legs, and the cloth over it. Points and their weights, thinned"""
    P, w, names = NOW['P'], NOW['w'], NOW['names']; g = [i for i, n in enumerate(names) if _side(n).split('.')[0] in ('hips', 'hip', 'knee')]; o = w[:, g].sum(1) > .6
    return [(P[o][::2], w[o][::2]), *NOW.get('laps', ())]
def _normals_of():
    import kit
    if NOW.get('N') is None: NOW['N'] = kit._normals(NOW['P'], NOW['T'])
    return NOW['N']
def _rest(pose, sides='LR'):
    """lays hands on the lap: the arm is turned until the palm lies flat on the thigh and along it, then every finger bends until it touches. Gives what to add to the pose"""
    add, done_, k, names, P, w = {}, {}, NOW['k'], NOW['names'], NOW['P'], NOW['w']; J = NOW['J']; N = _normals_of(); free = _sum(blend(pose), {}); solve = lambda more: _solve(_spread(_sum(free, more), 'rest', True))[1]
    W = solve({}); tops = np.concatenate([_skinned(W, p, q) for p, q in _lap()]); size = .01*k; low = tops.min(0)-.1*k; nx, nz = (int(q) for q in np.minimum(np.ptp(tops, 0)[[0, 2]]/size+22, 260)); top = np.full((nx, nz), -9.)
    np.maximum.at(top, tuple(np.clip(((tops-low)[:, [0, 2]]/size).round().astype(int), 0, (nx-1, nz-1)).T), tops[:, 1]); four = lambda a, how: how([np.roll(a, q, x) for q in (1, -1) for x in (0, 1)], 0); top = np.where(top < four(top, np.max)-.03*k, four(top, np.max)-.002*k, top)
    # the points of a skirt lie further apart than this grid: close the holes between them, but let the lap end where it ends
    wide_ = top.copy(); held = top > -8
    for _ in range(3): new = four(np.where(held, wide_, -9.), np.max); grown = new > -8; wide_ = np.where(held, wide_, new); held |= grown
    there = held
    for _ in range(3): there = four(there*1., np.min)*there > 0
    there |= top > -8; top = np.where(top > -8, top, np.where(there, wide_, -9.))
    for _ in range(3): top = np.where(there & (four(there*1., np.min) > 0), np.maximum(top, top*.4+four(top, np.mean)*.6), top)
    def gap(X):
        """how far points are over the lap, straight out of it"""
        q = np.clip((X-low)[:, [0, 2]]/size, 0, (nx-1.01, nz-1.01)); i = q.astype(int); f = q-i; a, b, c, d = top[i[:, 0], i[:, 1]], top[i[:, 0]+1, i[:, 1]], top[i[:, 0], i[:, 1]+1], top[i[:, 0]+1, i[:, 1]+1]; slope = np.hypot(b-a, c-a)/size
        return np.clip((X[:, 1]-(a*(1-f[:, 0])*(1-f[:, 1])+b*f[:, 0]*(1-f[:, 1])+c*(1-f[:, 0])*f[:, 1]+d*f[:, 0]*f[:, 1]))/np.sqrt(1+np.minimum(slope, 2)**2), -.5*k, .08*k)
    todo, left_ = list(sides), {}
    for s in todo:
        if f'hand.{s}' not in J or f'middle.tip.{s}' not in J or f'knee.{s}' not in J: continue
        part = lambda *q: np.nonzero(w[:, [i for i, n in enumerate(names) if n.endswith('.'+s) and _side(n) in q]].sum(1) > .7)[0]; hand, long = J[f'hand.{s}'], J[f'middle.{s}']-J[f'hand.{s}']; way = long/np.linalg.norm(long); b = NOW['axes'][f'middle.{s}'][0]; down = np.cross(b, way); down /= np.linalg.norm(down); across = np.cross(way, down)
        palm = part('hand'); palm = palm[(N[palm] @ down) > .45]; u, v = (P[palm]-hand) @ way, (P[palm]-hand) @ across; ok = u > .15*np.linalg.norm(long); palm, u, v = palm[ok], u[ok], v[ok]
        if len(palm) < 8: continue
        mu, mv = np.median(u), np.median(v); spots = [q for q in ((u < mu) & (v < mv), (u < mu) & (v >= mv), (u >= mu) & (v < mv), (u >= mu) & (v >= mv)) if q.any()]; g = 1 if hand[0] > 0 else -1
        hip, knee = (W[f'{q}.{s}'][1]*[1, 0, 1] for q in ('hip', 'knee')); leg = (knee-hip)/max(np.linalg.norm(knee-hip), 1e-6); beside = np.array([leg[2], 0, -leg[0]]); aim = leg-beside*g*.35; aim /= np.linalg.norm(aim)
        if np.linalg.norm(knee-hip) < .5*np.linalg.norm(J[f'knee.{s}']-J[f'hip.{s}']): continue      # no lap: this leg stands
        roots = [q for q in (part(f, f+'.mid', f+'.tip') for f in FINGERS) if len(q)]
        keys = [(f'shoulder.{s}', 0), (f'shoulder.{s}', 1), (f'shoulder.{s}', 2), (f'elbow.{s}', 0), (f'elbow.{s}', 1), (f'hand.{s}', 0), (f'hand.{s}', 2)]; most = np.array([50, 25, 16, 60, 45, 40, 14.]); here = _spread(free, 'rest', True)
        def room(n, i, d): lo, hi = NOW['limits'].get(n, ((-180, 180),)*3)[i]; q = here.get(n, (0, 0, 0))[i]; return float(np.clip(d, min(lo+3-q, 0), max(hi-3-q, 0)))      # breath and the like need a little
        least, last = (np.array([room(n, i, g*m) for (n, i), m in zip(keys, most)]) for g in (-1, 1))
        bend = {f: 0. if f == 'thumb' else -16. for f in FINGERS if f'{f}.tip.{s}' in J}; tips = {f: part(*[f+q for q in ('.mid', '.tip')]) for f in bend}      # laid down flat, and then the fingers bend
        curl = lambda c: {f'{f}{q}.{s}': (room(f'{f}{q}.{s}', 0, c[f]*m*(.4 if f == 'thumb' else 1)), 0, 0) for f in c for q, m in (('', .7), ('.mid', 1.), ('.tip', .6)) if f'{f}{q}.{s}' in J}
        flat = curl(bend)
        def more(x):
            m = {}
            for (n, i), d in zip(keys, x): m.setdefault(n, [0., 0., 0.])[i] = float(d)
            return m
        def off(x):
            M = solve({**more(x), **flat}); X = _skinned(M, P[palm], w[palm]); c = gap(X); R, p = M[f'hand.{s}']; to = (R @ way)*[1, 0, 1]; mid = X.mean(0)-hip; reach = np.linalg.norm(knee-hip); r = [1.4*(np.sort(c[q])[:max(1, q.sum()//5)].mean()-.001*k) for q in spots]+[4*min(0, float(np.sort(gap(_skinned(M, P[q], w[q])))[:4].mean())) for q in roots]
            return np.array(r+[.35*(mid @ beside+.012*k*g), .12*(mid @ leg-.66*reach), .035*k*(np.cross(aim, to)[1]), .035*k*max(0, .8-to @ aim)*2]+list(x/most*.006*k))
        # it can get stuck, so it sets out from several places: the arm as it hangs, two that often end well, and where the other hand came to lie
        ends = []
        for x in [np.zeros(len(keys)), np.array([-7, 5, -4, 8, 0, -13, -6.]), np.array([13, -7, 0, 0, 20, 0, 7.])]+list(done_.values()):
            x = np.clip(x, least, last); r = off(x)
            if np.min(r[:len(spots)]) > .11*k*1.4: continue
            for _ in range(30):
                D = np.stack([(off(x+np.eye(len(x))[i]*2)-r)/2 for i in range(len(x))], 1); step = np.linalg.lstsq(np.concatenate([D, np.eye(len(x))*.0003*k]), -np.concatenate([r, np.zeros(len(x))]), rcond=None)[0]; step *= min(1, 14/max(np.abs(step).max(), 1e-9)); y = np.clip(x+step, least, last); q = off(y); good = q @ q < r @ r
                if not good: y = np.clip(x+step*.35, least, last); q = off(y); good = q @ q < r @ r
                if not good: break
                done = np.abs(y-x).max() < .1; x, r = y, q
                if done: break
            ends.append((float(r @ r), len(ends), x, r))
        if not ends: continue
        cost, _, x, r = min(ends)
        done_[s] = x; now = more(x); left_[s] = cost
        if len(todo) == 2 == len(left_): one, two = sorted(left_, key=left_.get); todo += [two]*(left_[two] > 1.4*left_[one])      # one hand found a better place than the other: that one tries it, too
        for turn in range(9):
            M = solve({**now, **curl(bend)})
            for f, at in tips.items():
                if len(at): c = float(np.sort(gap(_skinned(M, P[at], w[at])))[:4].mean())-.001*k; bend[f] = float(np.clip(bend[f]+np.clip(math.degrees(c/(.075*k))*.6, -10, 10), -24, 20)) if c < .05*k else min(bend[f]+10, 8.)      # nothing under it: it hangs loose
        add.update({q: tuple(float(x) for x in v) for q, v in {**now, **curl(bend)}.items()})
    return add
def _lie(now=True):
    """the clips in which hands lie on the lap. Where they lie takes seconds to find, and depends on all that is worn there: so that is done once, when the script is through"""
    import kit
    for name in ('Sit', 'Kneel'):
        if name in kit.CLIPS and kit.CLIPS[name] is not NOW.get(name): continue      # the game's own
        rest = _rest(name, 'LR' if name == 'Sit' else 'L') if now and 'w' in NOW else {}; NOW.setdefault('on', {})[name] = rest; act(name, 5, lambda t: _sum(blend(name), {**_breath(t), **_blink(t, 5), **rest})); NOW[name] = kit.CLIPS[name]
def _clips(pace=None):
    still = lambda n: lambda t: _sum(blend(n), {**_breath(t), **_blink(t, 5)}); legs = 'foot.L' in NOW['J'] and 'knee.L' in NOW['J']; arms = 'elbow.L' in NOW['J']
    act('Stand', 5, lambda t: _sum(blend('Stand'), {**_breath(t), **_blink(t, 5), 'hips': (0, 0, .5*_wave(t)), 'spine': (0, 0, -.5*_wave(t)), 'head': (.5*_wave(t, .1), 1.5*_wave(t), 0)}), ground=True)
    if legs: T, f, v = _walk(pace); act('Walk', T, lambda t: _sum(f(t), {})); NOW['pace'] = v; _lie(False)
    ease = lambda t: _soft(min(t, 1-t)*2, .12, .82)
    if arms: act('Reach', 3, lambda t: _sum(between('Stand', 'Reach', float(ease(t))), _breath(t)), ground=True)
    act('Look', 5, lambda t: _sum(between('Stand', blend('Look', {'back': (0, 16*(1 if t < .5 else -1), 0), 'nod': (4, 52*(1 if t < .5 else -1), 0), 'eye': (0, 14*(1 if t < .5 else -1), 0)}), float(_soft(min(t % .5, .5-t % .5)*4, .1, .75))), {**_breath(t), **_blink(t, 5)}), ground=True)


# ---------- making a body
def _bones(names, up, J, limits, scale=1., whole=None):
    import kit
    if kit.JOINTS: raise ValueError('there are joints already: human() or skeleton() comes first, and joint() can add to it')
    NOW.clear(); names = [n for n in names if n in J]; up = {n: up[n] for n in names}
    NOW.update(gone=set(whole or ())-set(names), names=names, up=up, J={n: np.asarray(J[n], 'f8') for n in names}); NOW['sides'] = {n for n in names if n.endswith('.L')} | {'grip.L', 'reach.L', 'plant.L'}; NOW['twists'] = {n: t for n, t in _twists().items() if n in J}
    for k, v in (limits or {}).items():
        if not any(k in (n, _side(n)) for n in names if 'twist' not in n): raise ValueError(f'limits: there is no joint "{k}". There are: {", ".join(dict.fromkeys(_side(n) for n in names if "twist" not in n))}')
        try: ok = np.shape(v) == (3, 2)
        except ValueError: ok = False
        if not ok: raise ValueError(f'limits: "{k}" wants three pairs of degrees, how far it bends, turns and tips, such as ((-20, 118), (-40, 42), (-22, 45)), not {v}')
    NOW['limits'] = {n: (limits or {}).get(n, (limits or {}).get(_side(n), LIMITS.get(_side(n)))) for n in names if 'twist' not in n}; NOW['axes'] = _axes(NOW['J'], whole); NOW['low'] = 0.; NOW['thin'] = {}
    for n in names:
        k = _side(n); side = n[-2:] if k != n else ''; J_ = NOW['J']; row = {'hips': 'spine', 'spine': 'spine.1', 'spine.1': 'spine.2', 'spine.2': 'chest', 'chest': 'neck', 'neck': 'neck.1', 'neck.1': 'head', 'collar': 'shoulder', 'shoulder': 'elbow', 'elbow': 'hand', 'hand': 'middle', 'hip': 'knee', 'knee': 'foot', 'foot': 'toes', **{f: f+'.mid' for f in FINGERS}, **{f+'.mid': f+'.tip' for f in FINGERS}}
        a = J_[n]; to = J_.get(f'{row.get(k)}{side}', J_.get(row.get(k))); part = None
        if to is None: to = a+{'head': (0, .16, .01), 'jaw': (0, -.03, .07), 'eye': (0, 0, .012), 'lid': (0, 0, .012), 'toes': (0, 0, .06)}.get(k, _unit(a-J_[up[n]])*.022 if up[n] else (0, .1, 0))*np.array(scale) if k in ('head', 'jaw', 'eye', 'toes') else a+(_unit(a-J_[up[n]])*(.022 if k.endswith('.tip') else .08)*scale if up[n] else np.array([0, .1, 0]))
        if n in NOW['twists']: _, p, q, _ = NOW['twists'][n]; s = 0 if '.twist1' not in k else .33; part = (J_[p]+(J_[q]-J_[p])*(s+(.42 if k.startswith('elbow') else .02)), J_[p]+(J_[q]-J_[p])*(s+(.67 if k.startswith('elbow') else .30)))
        elif k in ('shoulder', 'hip') and f'{k}.twist{side}' in J_: part = (a+(to-a)*.68, to)
        elif k == 'elbow' and f'{k}.twist{side}' in J_: part = (a, a+(to-a)*.40)
        r = _THIN.get(k, _THIN.get(k.split('.')[0], .012))*scale*(.8 if k.endswith(('.mid', '.tip')) else 1); NOW['thin'][n] = r
        b, t, s, C = NOW['axes'][n]; far = NOW['limits'].get(n); lim = {} if not far else {'limits': [list(map(float, x)) for x in far], 'axes': [[round(float(q), 5) for q in v] for v in (b, t, s)], 'straight': [round(float(q), 6) for q in _quat(C)]}
        kit.JOINTS.append(dict(name=n, a=[float(x) for x in _kit(a)], b=[float(x) for x in _kit(to)], r=float(r), up=up[n], **({'c': [[float(x) for x in _kit(v)] for v in part]} if part else {}), **lim))

def _shaped(P, J, w, names, up, long, thick, size):
    """longer, thicker or larger limbs: every joint stretches its own skin along its bone, and what hangs on it moves along"""
    at = {n: i for i, n in enumerate(names)}; new, S = np.array(J), {}; big = {}; own = lambda d, n: float((d or {}).get(n, (d or {}).get(_side(n), 1.)))
    ends = {'hips': 'spine', 'spine': 'spine.1', 'spine.1': 'spine.2', 'spine.2': 'chest', 'chest': 'neck', 'neck': 'neck.1', 'neck.1': 'head', 'collar': 'shoulder', 'shoulder': 'elbow', 'elbow': 'hand', 'hand': 'middle', 'hip': 'knee', 'knee': 'foot'}
    for d in (long, thick, size):
        for k in d or {}:
            if k not in names and k+'.L' not in names: raise ValueError(f'there is no joint "{k}" to change. There are: {", ".join(dict.fromkeys(_side(n) for n in names if "twist" not in n))}')
    for n in names:
        p = up[n]; big[n] = own(size, n)*(big[p] if p else 1.); base = n.replace('.twist1', '').replace('.twist', ''); e = ends.get(_side(base)); side = base[-2:] if _side(base) != base else ''; e = at.get(f'{e}{side}', at.get(e)); d = _unit(J[e]-J[at[base]]) if e is not None else np.array([0, 1., 0]); D = np.outer(d, d)
        S[n] = big[n]*(D*own(long, base)+(np.eye(3)-D)*own(thick, base))
        if p: new[at[n]] = new[at[p]]+S[p] @ (J[at[n]]-J[at[p]])
    out = np.zeros_like(P)
    for n in names: g = np.nonzero(w[:, at[n]])[0]; out[g] += w[g, at[n], None]*((P[g]-J[at[n]]) @ S[n].T+new[at[n]])
    return out, new

def _shut(P, N, T, who, reach, many=28):
    """how much of the open air a corner doesn't see, 0 to 1, because the surface itself stands in the way within reach"""
    i = np.arange(many)+.5; z, a = 1-2*i/many, i*2.39996; ways = np.stack([np.sqrt(1-z*z)*np.cos(a), np.sqrt(1-z*z)*np.sin(a), z], 1)
    lo, hi = P[who].min(0)-reach*.5, P[who].max(0)+reach*.5; F = T[((P[T] > lo) & (P[T] < hi)).all(2).any(1)]; A, E, G = P[F[:, 0]], P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]; O = P[who]+N[who]*reach*.02; hit, all_ = np.zeros(len(who)), np.zeros(len(who))
    for d in ways:
        c = np.cross(d, G); det = (E*c).sum(1); det = np.where(np.abs(det) < 1e-14, 1e-14, det); ahead = N[who] @ d; see = ahead > .1; S = O[see][:, None]-A[None]; u = (S*c).sum(2)/det; r = np.cross(S, E[None]); v = (r @ d)/det; t = (r*G).sum(2)/det
        all_[see] += ahead[see]; hit[see] += ahead[see]*((u >= 0) & (v >= 0) & (u+v <= 1) & (t > 0) & (t < reach)).any(1)
    return hit/np.maximum(all_, 1e-9)

def human(name='body', tall=1.78, woman=0., build=0., face=0, beard=0., brows=1., mat=None, eyes='#5B4632', arms=1., legs=1., head=1., hands=1., feet=1., long=None, thick=None, size=None, limits=None, clips=True, pace=None):
    """a grown person with a skeleton of 71 joints and the clips Stand, Walk, Sit, Kneel, Reach and Look. woman: 0 to 1. build: -1 lean to 1 heavy. face: another number, another face. beard: 0 to 1. brows: 0 takes them and the lashes away.
    long, thick, size: {joint: times} for what is no ordinary person. Gives the skin as a part; its eyes are parts of their own"""
    import kit
    if not .3 <= float(tall) <= 12: raise ValueError(f'human(tall={tall}): metres, from .3 to 12')
    if not (0 <= float(woman) <= 1 and -1 <= float(build) <= 1): raise ValueError('human(): woman goes from 0 to 1, build from -1 to 1')
    F = _form(); names, up = F['names'], dict(zip(F['names'], F['up'])); P = F['man']*(1-woman)+F['woman']*woman; J = F['places'][0]*(1-woman)+F['places'][1]*woman; w = F['weights']; at = {n: i for i, n in enumerate(names)}; quads = F['quads']; T = _tri(quads); pairs = _beside(T, len(P))
    if face:
        c = np.clip(np.random.default_rng(int(face) % 2**32).normal(0, 1.05, len(F['shapes'])), -1.9, 1.9)*np.array([.5, .7]+[1.]*(len(F['shapes'])-2)); d = np.zeros((F['few'], 3)); d[F['head']] = np.tensordot(c, F['shapes'], 1); d = _finer(d)
        for s in 'LR': i = at[f'eye.{s}']; g = np.exp(-(np.linalg.norm(P-J[i], axis=1)/.016)**2); J = J.copy(); J[i] += (g[:, None]*d).sum(0)/g.sum()
        P = P+d
    if build:
        N = kit._normals(P, T); more = {'hips': .020, 'spine': .030, 'spine.1': .034, 'spine.2': .022, 'chest': .013, 'neck': .010, 'neck.1': .008, 'head': .0022, 'jaw': .006, 'collar': .008, 'shoulder': .012, 'elbow': .006, 'hand': .0016, 'hip': .020, 'knee': .009, 'foot': .0016}; much = w @ np.array([more.get(_side(n).split('.twist')[0], .0008) for n in names])
        belly = np.exp(-((P[:, 1]-1.02)/.13)**2-(P[:, 0]/.13)**2)*(N[:, 2] > 0)*w[:, [at[k] for k in ('hips', 'spine', 'spine.1', 'spine.2')]].sum(1); shut = np.exp(-(np.minimum(*(np.linalg.norm(P-J[at[f'eye.{s}']], axis=1) for s in 'LR'))/.025)**2)
        P = P+_even(N, pairs, 12)*_even((much*(1-shut)*(1 if build > 0 else .38)+belly*(.045 if build > 0 else .008)), pairs, 25)[:, None]*build
    thick = {**({'neck': 1-.12*float(woman), 'neck.1': 1-.12*float(woman)} if woman else {}), **(thick or {})}
    long = {**{k: float(arms) for k in ('shoulder', 'elbow') if arms != 1}, **{k: float(legs) for k in ('hip', 'knee') if legs != 1}, **(long or {})}; size = {**{k: float(v) for k, v in (('head', head), ('hand', hands), ('foot', feet)) if v != 1}, **(size or {})}
    if long or thick or size: P, J = _shaped(P, J, w, names, up, long, thick, size)
    low, k = P[:, 1].min(), float(tall)/np.ptp(P[:, 1]); P = (P-[0, low, 0])*k; J = (J-[0, low, 0])*k
    _bones(names, up, {n: J[i] for i, n in enumerate(names)}, limits, k); NOW.update(P=P, w=w, k=k, T=T, few=(P[:F['few']], w[:F['few']]))
    if mat is None: mat = skin()
    o = kit.mesh(name, _kit(P), T, mat, 180); o.worked = True; o.light = NOW['light'] = _laid(F); m = F['marks']; N = kit._normals(P, T)
    for q in ('scalp', 'beard', 'brow', 'nail'): kit.paint(o, q, m[q])
    kit.paint(o, 'lips', m['lip']); spots = [(n, r, s) for e in 'LR' for n, r, s in ((f'elbow.{e}', .04, .5), (f'knee.{e}', .05, .35), *((f'{f}{q}.{e}', .011, .7) for f in FINGERS for q in ('', '.mid', '.tip')), (f'toes.{e}', .05, .5), (f'foot.{e}', .05, .3))]; red = np.zeros(len(P))
    for n, r, s in spots: red = np.maximum(red, s*np.exp(-(np.linalg.norm(P-J[at[n]], axis=1)/(r*k))**2*.6))
    h = J[at['head']]; q = (P-(J[at['eye.L']]+J[at['eye.R']])/2)/k; own = w[:, at['head']]+w[:, at['jaw']]; red = np.maximum(red, own*np.maximum.reduce([.75*np.exp(-((q[:, 0])**2/.0003+(q[:, 1]+.043)**2/.0004))*(q[:, 2] > 0), .55*np.exp(-((np.abs(q[:, 0])-.040)**2/.0004+(q[:, 1]+.036)**2/.0004))*(q[:, 2] > -.03), .9*_soft(np.abs(q[:, 0]), .070, .080)*(np.abs(q[:, 1]+.02) < .045)*(1-m['scalp'])]))
    kit.paint(o, 'blush', np.maximum(red, m['nail']*.6)); kit.paint(o, 'hairs', np.maximum(np.maximum(m['scalp'], m['brow']**(1+2*float(woman))*.55*float(brows)), np.minimum(_even(m['beard'], pairs, 14), m['beard']*.5+.5*_even(m['beard'], pairs, 5))*float(beard))); hollow = np.clip((_even(P, pairs, 6)-P)*N, -1, 1).sum(1)/k; near = np.nonzero((np.abs(q[:, 0]) < .034) & (np.abs(q[:, 1]+.071) < .022) & (q[:, 2] > -.03))[0]; A = q[near]; d = A[None]-A[:, None]; far = np.linalg.norm(d, axis=2)
    shut = ((far < .0065) & ((N[near] @ N[near].T) < -.35) & ((d*N[near][:, None]).sum(2) > 0)).any(1); inner = np.zeros(len(P)); inner[near] = shut*(1-.8*_soft(np.abs(q[near, 0]), .010, .026))      # where lip lies on lip no light comes in
    # nor into a nostril: dark is where most ways out meet the nose again
    near = np.nonzero((np.abs(q[:, 0]) < .024) & (np.abs(q[:, 1]+.040) < .020) & (q[:, 2] > -.03) & (own > .5))[0]; deep = np.zeros(len(P)); deep[near] = _soft(_shut(P, N, T, near, .02*k), .38, .62)
    kit.paint(o, 'cavity', np.maximum(np.maximum(_soft(hollow, .0009, .0035), _even(inner, pairs, 1)), deep)); kit.paint(o, 'hairs', np.maximum(o.masks['hairs'], deep*.95))
    for s in 'LR': _eye(f'eyeball.{s}', J[at[f'eye.{s}']], (F['eye'][0]*(1-woman)+F['eye'][1]*woman)*k*float(size.get('head', 1)), eyes, f'eye.{s}')
    e = (J[at['eye.L']]+J[at['eye.R']])/2; g = float(size.get('head', 1))*k; o.near = [(*_kit(e+np.array([0, -.03, .01])*g), .12*g, 3.4)]+[(*_kit((J[at[f'middle.{s}']]+J[at[f'hand.{s}']])/2), .10*k, 1.5) for s in 'LR']
    if brows and mat.mask: _lashes(float(brows), P, N, m['brow'], J[at['eye.L']], g, next(iter(mat.mask.values())), float(woman))
    if clips: _clips(pace)
    return o

def skin(name='skin', color='#C4967C', hair='#2B211B', lips='#A8604F', blush='#B9695A', **more):
    """skin as a material: its hair, lips, and where blood shines through, are painted on by human()"""
    import kit
    return kit.material(name, color, **{**dict(kind='skin', rough=.50, var=.20, scale=11., dirt=.25, grime=(.16, .055, .035), bump=1., mask={'hairs': hair, 'lips': lips, 'blush': blush}), **more})

def _lashes(much, P, N, brow, eye, g, color, woman=0.):
    """brows and lashes: ribbons so thin that the engine draws them as hair"""
    import kit
    rng = np.random.default_rng(7); f = NOW['T'][brow[NOW['T']].mean(1) > .3+.25*woman]; size = brow[f].mean(1)**(1+3*woman)*np.linalg.norm(np.cross(P[f[:, 1]]-P[f[:, 0]], P[f[:, 2]]-P[f[:, 0]]), axis=1); many = int(900*(1-.4*woman)*min(much, 2)); f = f[rng.choice(len(f), many, p=size/size.sum())]; b = rng.dirichlet((1, 1, 1), many)[:, :, None]; p, n = (P[f]*b).sum(1), _rows((N[f]*b).sum(1)); out = np.sign(p[:, 0]); x = np.abs(p[:, 0])/g
    d = np.stack([out, np.interp(x, (.012, .025, .045, .058), (1.5, .55, .05, -.45)), 0*x], 1)+rng.normal(0, .16, (many, 3)); d = _rows(d-n*(d*n).sum(1, keepdims=True)); long = rng.uniform(.0065, .0105, many)[:, None]*g; rows = [np.stack([p-n*.0004*g, p+d*long*.5+n*.0009*g, p+d*long+n*.0007*g], 1)]; across = [np.cross(d, n)]; wide = [np.full(many, .00026*g)]
    for e in _FORM['lash']:
        q = P[e]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; t = np.sort(rng.uniform(.05, .98, 75)); q = np.stack([np.interp(t*s[-1], s, q[:, i]) for i in range(3)], 1); c = eye*[np.sign(q[0, 0])*np.sign(eye[0]), 1, 1]; fan = (q[:, 0]-c[0])/(.013*g); d = _rows(np.stack([fan*.55, .05+0*fan, 1-.25*np.abs(fan)], 1)+rng.normal(0, .07, (75, 3))); l = (.0055+.0035*np.sin(np.pi*np.clip(t, 0, 1)))[:, None]*g*rng.uniform(.75, 1.1, 75)[:, None]
        rows.append(np.stack([q, q+d*l*.55+[0, -.0002*g, 0], q+d*l+np.array([0, .30, 0])*l], 1)); across.append(_rows(np.cross(d, [0, 1., 0]))); wide.append(np.full(75, .00036*g))
    L, S, w = np.concatenate(rows), np.concatenate(across), np.concatenate(wide)[:, None, None]*np.array([1., .8, .12])[None, :, None]; A = np.stack([L-S[:, None]*w/2, L+S[:, None]*w/2], 2).reshape(-1, 3); q = np.array([[0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4]])
    o = kit.mesh('brows and lashes', _kit(A), (np.arange(len(L))[:, None, None]*6+q[None]).reshape(-1, 3), kit.material('hair of the face', color, 'plain', .65), 180); o.worked = True; o.strand = np.tile([[0, 0], [1, 0], [0, .5], [1, .5], [0, 1], [1, 1]], (len(L), 1)); return o

def _eye(name, at, r, color, joint):
    import kit
    key = f'eyeball {color}'
    white = kit.MATERIALS.get(key) or kit.material(key, '#D8D0C8', 'plain', .12, var=.04, dirt=0., bump=0., mask={'iris': color, 'pupil': '#050404', 'veins': '#B98A80'}); a = np.r_[np.linspace(0, .62, 25), np.linspace(.62, math.pi, 21)[1:]]; th = np.linspace(0, 2*math.pi, 97)[:-1]; far = r*(1+.055*np.exp(-(a/.42)**2.)); P = [(0, 0, far[0])]
    for x, q in zip(a[1:-1], far[1:-1]): P += [(q*math.sin(x)*math.cos(t), q*math.sin(x)*math.sin(t), q*math.cos(x)) for t in th]
    P.append((0, 0, -r)); n = len(th); T = [(0, 1+j, 1+(j+1) % n) for j in range(n)]
    for i in range(len(a)-3): T += [t for j in range(n) for t in ((1+i*n+j, 1+(i+1)*n+j, 1+(i+1)*n+(j+1) % n), (1+i*n+j, 1+(i+1)*n+(j+1) % n, 1+i*n+(j+1) % n))]
    e = len(P)-1; T += [(e, e-n+(j+1) % n, e-n+j) for j in range(n)]; P = np.array(P); o = kit.mesh(name, _kit(P+at), T, white, 180); o.near = [(*_kit(at), 1.3*r, 5.)]; rows = [*range(3, 24, 4), 24, 28, 32, 36, 40, 43]; c = lambda i, j: 1+(i-1)*n+j % n      # its own few triangles: thinned blindly the iris would lose its circle
    o.light = np.array([(0, c(3, j), c(3, j+4)) for j in range(0, n, 4)]+[q for a_, b_ in zip(rows, rows[1:]) for j in range(0, n, 4) for q in ((c(a_, j), c(b_, j), c(b_, j+4)), (c(a_, j), c(b_, j+4), c(a_, j+4)))]+[(e, c(43, j+4), c(43, j)) for j in range(0, n, 4)]); g = np.arccos(np.clip(P[:, 2]/np.linalg.norm(P, axis=1), -1, 1)); o.worked = True
    kit.paint(o, 'iris', _soft(g, .53, .47)); kit.paint(o, 'pupil', _soft(g, .20, .15)); kit.paint(o, 'veins', .5*_soft(g, .8, 1.3)); turn = np.arctan2(P[:, 1], P[:, 0]); thread = .5+.5*np.sin(turn*31+3*np.sin(turn*5))*np.sin(turn*17+1); kit.paint(o, 'cavity', np.maximum(.8*_soft(g, .42, .5)*_soft(g, .57, .51), .45*thread*_soft(g, .52, .46)*_soft(g, .16, .24))); kit.hold(o, joint); return o

def skeleton(places=None, tall=1.78, limits=None, clips=True, pace=None, thick=1.):
    """the same skeleton for a body of your own: joints by the same names, so that every clip and rule for people fits it. places: {'elbow.L': (x, y, z)} puts joints where your body has them; one side is enough,
    what hangs on a joint goes with it, and None takes it away with all that hangs on it"""
    places = {'lid': None, **(places or {})} if 'lid.L' not in (places or {}) else places
    F = _form(); names, up = F['names'], dict(zip(F['names'], F['up'])); k = float(tall)/np.ptp(F['man'][:, 1]); J = {n: p*k for n, p in zip(names, (F['places'][0]-[0, F['man'][:, 1].min(), 0]))}; given = {}
    for n, p in (places or {}).items():
        for q, g in ((n, 1),) if _side(n) != n or n in J else ((n+'.L', 1), (n+'.R', -1)):
            if q not in J: raise ValueError(f'skeleton(): there is no joint "{q}". There are: {", ".join(dict.fromkeys(_side(m) for m in names if "twist" not in m))}')
            given[q] = None if p is None else _own(np.array(p, 'f8')*[g, 1, 1])
    for n in list(given):
        o = n[:-1]+('R' if n.endswith('L') else 'L') if _side(n) != n else None
        if o and o not in given: given[o] = None if given[n] is None else given[n]*[-1, 1, 1]
    new, gone = {}, set()
    for n in names:
        p = up[n]
        if (p and p in gone) or (n in given and given[n] is None): gone.add(n)
        new[n] = given[n] if given.get(n) is not None else J[n]+(new[p]-J[p] if p else 0)
    if len(new)-len(gone) < 2: raise ValueError('skeleton(): it needs more than one joint')
    for row in (BACK, NECK):      # what lies between two that were given is shared out between them
        a, b = ('hips', 'neck') if row is BACK else ('neck', 'head')
        if a in new and b in new:
            for n in row:
                if n in new and n not in given and n not in (a, b): new[n] = new[a]+(new[b]-new[a])*((J[n]-J[a]) @ (J[b]-J[a])/((J[b]-J[a]) @ (J[b]-J[a])))+(J[n]-J[a]-(J[b]-J[a])*((J[n]-J[a]) @ (J[b]-J[a])/((J[b]-J[a]) @ (J[b]-J[a]))))*np.linalg.norm(new[b]-new[a])/np.linalg.norm(J[b]-J[a])
    for n, (_, a, b, _) in _twists().items():
        if n in new and b in new: new[n] = new[a]+(new[b]-new[a])*(np.linalg.norm(J[n]-J[a])/np.linalg.norm(J[b]-J[a]))
        if b in gone: gone.add(n)
    # which way a hand or a leg bends is seen by what hangs on it, also where that was taken away
    _bones([n for n in names if n not in gone], {n: up[n] for n in names if n not in gone}, {n: p for n, p in new.items() if n not in gone}, limits, k*float(thick), new); feet = [new[n][1] for n in NOW['J'] if _side(n) in ('foot', 'toes')]; NOW['low'] = min(feet)-.05*k if feet else 0.
    if clips: _clips(pace)
    return dict((n, tuple(float(x) for x in _kit(p))) for n, p in NOW['J'].items())
def spot(name):
    """where a joint of the body is, as it is built: (x, y, z)"""
    if name not in NOW.get('J', {}): raise ValueError(f'there is no joint "{name}". There are: {", ".join(NOW.get("names", [])) or "none, make a body first"}')
    return tuple(float(x) for x in _kit(NOW['J'][name]))

def _worn():
    """the body's skin and which joints move it: whatever is made for it, clothes too, goes along with the nearest of it"""
    if 'w' not in NOW: return {}
    if 'Sit' in NOW: _lie()
    w = NOW['w']; top = np.argsort(-w, 1, kind='stable')[:, :8]; much = np.take_along_axis(w, top, 1); much = much/much.sum(1, keepdims=True); return dict(skin=dict(P=_kit(NOW['P']).astype('<f4').tobytes(), ids=np.where(much > 0, top, 0).astype('u1').tobytes(), w=much.astype('<f4').tobytes()))


# ---------- clothes and hair
def wear(name, over, mat, gap=.006, thick=.004, loose=0, folds=0., hide=True, wide=None, hang=0.):
    """cloth over a part of the body, with its hem turned in. over: names of joints whose skin it covers, or f(P) with P the points in the kit's axes, above 0 where it lies. gap: metres from the skin.
    loose: rounds in which it is pulled smooth over hollows. wide: f(P) more metres outwards. hang: 0 to 1, how straight it falls from chest and back, from the seat down each leg and from the shoulder down each sleeve, instead of following every hollow. folds: metres that its folds stand out, most where the limbs bend and over the hem. The skin well under it is left out, so that it can't come through"""
    import kit
    if 'w' not in NOW: raise ValueError(f'wear("{name}"): it goes over a human(), so make one first')
    P, T, w, k, names = NOW['P'], NOW['T'], NOW['w'], NOW['k'], NOW['names']; pairs = _beside(T, len(P))
    if callable(over): field = np.asarray(over(_kit(P)), 'f8').reshape(-1)
    else:
        over = [over] if isinstance(over, str) else list(over); g = [i for i, n in enumerate(names) if any(n == o or _side(n) == o or n.replace('.twist1', '').replace('.twist', '') == o or _side(n).split('.twist')[0] == o for o in over)]
        if not g: raise ValueError(f'wear("{name}"): there is no joint of {over}')
        field = _even(w[:, g].sum(1)-.5, pairs, 8)
    if not (field > 0).any(): raise ValueError(f'wear("{name}"): it covers nothing of the skin')
    if (field > 0).all(): raise ValueError(f'wear("{name}"): it covers all of the skin, and cloth needs a hem somewhere. Leave the head or the hands free, such as with over=lambda P: 1.5-P[:, 2]')
    N = kit._normals(P, T); under = NOW.setdefault('cover', np.zeros(len(P))); gap = gap+_even(under, pairs, 4)/k; out = P+N*(gap*k)[:, None]
    if wide is not None: out = out+_even(N, pairs, 6)*np.broadcast_to(np.asarray(wide(_kit(P)), 'f8').reshape(-1, 1), (len(P), 1))
    if loose:
        near = field > -.4
        for _ in range(int(loose)): m = _even(out, pairs, 1, near*.8); inside = ((m-P)*N).sum(1); out = m+N*np.maximum(0, gap*k*.85-inside)[:, None]
    if hang:      # cloth spans a hollow and doesn't dip into it: between chest and arm, below the shoulder's muscle, behind the knee
        M = _rows(_even(N, pairs, 5)); on = hang*_soft(field, .02, .30); keep_ = .9*on
        for _ in range(120): m = ((_even(out, pairs, 1)-out)*M).sum(1); out = out+M*(np.maximum(m, 0)*keep_)[:, None]
        out = _even(out, pairs, 6, on*.5)
    if hang:
        J = NOW['J']; of = lambda *k: w[:, [i for i, n in enumerate(names) if _side(n).split('.')[0] in k]].sum(1); arm = _soft(of('collar', 'shoulder', 'elbow', 'hand', *FINGERS), .15, .55); c = J['spine.1'] if 'spine.1' in J else J['hips']; top = J['chest'][1]+.19*k
        level = (np.array([1., 0, 0]), np.array([0, 0, 1.]))
        # each: where, the line it falls round, how far down, two ways across, what it may draw in for each centimetre, which side the other leg is on
        falls = [((1-arm)*(field > -.02)*(P[:, 1] < top)*_soft(P[:, 1], J['hips'][1]-.09*k, J['hips'][1]-.01*k), c*[1, 0, 1]+P*[0, 1, 0], top-P[:, 1], *level, .0005, 0)]
        for s_, g in (('L', 1), ('R', -1)):
            mine = lambda *k: w[:, [i for i, n in enumerate(names) if n.endswith('.'+s_) and _side(n).split('.')[0] in k]].sum(1)
            if f'foot.{s_}' in J and f'knee.{s_}' in J: a, b, d = J[f'hip.{s_}'], J[f'knee.{s_}'], J[f'foot.{s_}']; c = np.stack([np.interp(P[:, 1], (d[1], b[1], a[1]), (d[q], b[q], a[q])) if q != 1 else P[:, 1] for q in range(3)], 1); falls.append((_soft(mine('hip', 'knee', 'foot'), .3, .9)*(field > -.02), c, a[1]-.07*k-P[:, 1], *level, .0004, g))
            if f'elbow.{s_}' in J and f'hand.{s_}' in J:
                a, b, d = J[f'shoulder.{s_}'], J[f'elbow.{s_}'], J[f'hand.{s_}']; l1, l2 = np.linalg.norm(b-a), np.linalg.norm(d-b); x, y = (b-a)/l1, (d-b)/l2; t, u = (P-a) @ x, (P-b) @ y; low = u > 0; e = _unit(np.cross(d-a, [0, 0, 1.])); falls.append((_soft(mine('shoulder', 'elbow', 'hand'), .35, .95)*(field > -.02), np.where(low[:, None], b+np.maximum(u, 0)[:, None]*y, a+np.minimum(t, l1)[:, None]*x), np.where(low, l1+u, np.minimum(t, l1))-.03*k, e, _unit(np.cross(e, d-a)), .0007, 0))
        for on, c, down, x, y, slack, g in falls:
            q = out-c; row, col = np.clip(down/(.01*k), 0, 119).astype(int), np.floor((np.arctan2(q @ x, q @ y)/(2*np.pi)+.5)*48).astype(int) % 48; far = np.hypot(q @ x, q @ y); o = (on > .1) & (down > -.01*k); R = np.zeros((120, 48)); np.maximum.at(R, (row[o], col[o]), far[o])
            for i in range(1, 120): R[i] = np.maximum(R[i], np.maximum(R[i-1], (R[i-1]+np.roll(R[i-1], 1)+np.roll(R[i-1], -1))/3)-(slack+.004*(1-hang))*k)
            for _ in range(60): a, b = np.roll(R, 1, 1), np.roll(R, -1, 1); R = np.maximum(R, 2*a*b*math.cos(2*np.pi/48)/np.maximum(a+b, 1e-6))      # it spans the hollow of breastbone and spine
            for _ in range(2): R = (np.roll(R, 1, 1)+2*R+np.roll(R, -1, 1))/4
            more = np.where(o, np.maximum(R[row, col]-far, 0)*on*hang*_soft(down, 0, .10*k), 0)
            if g: more = more*(1-.75*_soft(-g*(q @ x)/np.maximum(far, 1e-6), .1, .8))      # two legs of cloth have to pass each other
            more = np.maximum(_even(more, pairs, 4, o*1.), 0); out = out+((q @ x)[:, None]*x+(q @ y)[:, None]*y)/np.maximum(far, 1e-6)[:, None]*more[:, None]
    if folds:      # cloth is longer than what it covers, so it buckles where a limb bends and where it comes to rest, across the limb and most on the inner side. Elsewhere it lies smooth
        J = NOW['J']; s = kit.seed_of(name) % 97; lean = np.zeros_like(P); M = _rows(_even(N, pairs, 5)); rough = lambda f, q=0, o=1: kit.noise(P/k, f, o, s+q)
        for i, n in enumerate(names):
            m = _side(n).split('.twist')[0]; q = {'shoulder': 'elbow', 'elbow': 'hand', 'hip': 'knee', 'knee': 'foot'}.get(m); lean += w[:, i, None]*(_unit(J[f'{q}.{n[-1]}']-J[f'{m}.{n[-1]}']) if q and f'{q}.{n[-1]}' in J else np.array([0, -1., 0]))
        lean = _rows(lean); d = np.zeros(len(P)); warp = .9*rough(6.)+.35*rough(17., 5)
        # joint: metres along the limb from it to the middle of its folds, how far they go, from one to the next, how high, the side they lie on, how much of them goes all round, how they slant
        for n, (at_, far, wave, high, way, all_, slant) in dict(elbow=(.0, .065, .040, .8, (.2, 0, 1.), .14, .8), knee=(.01, .085, .046, .9, (0, 0, -1.), .22, .35), foot=(-.075, .07, .042, 1., (0, 0, 1.), .55, .2), hand=(-.05, .04, .034, .45, (0, 0, 1.), .3, .5), shoulder=(.07, .075, .05, .55, (-1., -.5, .3), .1, 1.1), hip=(.03, .08, .05, .6, (-.6, 0, .8), .08, 1.3)).items():
            for q in [x for x in names if _side(x) == n]:
                g = 1. if J[q][0] >= 0 else -1.; v = (P-J[q])/k; near = np.exp(-((v*lean).sum(1)-at_)**2/far**2)*_soft(np.linalg.norm(v-lean*(v*lean).sum(1)[:, None], axis=1), .20, .13); side = _rows(np.cross(lean, [0, 0, 1.])); a = ((v*lean).sum(1)+slant*(v*side).sum(1)*g*.6)/wave
                turn = np.cos(2*np.pi*(a+warp*.55)); d += high*near*(all_+(1-all_)*_soft(M @ _unit(np.array(way)*[g, 1, 1]), -.1, .75))*np.clip(turn, -.35, 1)*np.clip(.6+1.6*rough(9., 9), .1, 1.2)
        d += .16*np.clip(rough(5., 3), -.6, .6)*_soft(((out-P)*N).sum(1), 0, .02*k)      # and is nowhere quite even
        out = out+N*np.maximum(_even(d*folds*.48*k, pairs, 1), -np.maximum(((out-P)*N).sum(1)-under-.003*k, 0)*.7)[:, None]
    if under.any(): h = ((out-P)*N).sum(1); out = out+N*_even(np.where(under > 0, np.maximum(under+.006*k-h, 0), 0), pairs, 1)[:, None]      # never through what is worn below
    NOW['cover'] = np.where(_near_rim(-field, pairs, 3), np.maximum(under, ((out-P)*N).sum(1)), under)
    # cut along the line where the field is 0, through the triangles, so that a hem is a line and not a row of teeth
    keep = field > 0; F = T[keep[T].any(1)]; pts, fld = [out], len(P); new = {}; extra, tris = [], []
    def cut(a, b):
        key = (a, b) if a < b else (b, a)
        if key not in new: t = field[key[0]]/(field[key[0]]-field[key[1]]); new[key] = len(P)+len(extra); extra.append((key[0], key[1], t))
        return new[key]
    whole = keep[F].all(1); tris = [F[whole]]
    for f in F[~whole]:
        s = [keep[i] for i in f]; n = sum(s); r = s.index(True) if n == 1 else (s.index(False)+1) % 3; a, b, c = (int(f[(r+q) % 3]) for q in range(3))
        if n == 1: tris.append([[a, cut(a, b), cut(a, c)]])
        else: x, y = cut(b, c), cut(a, c); tris.append([[a, b, x], [a, x, y]])
    e = np.array(extra); a, b, t = e[:, 0].astype(int), e[:, 1].astype(int), e[:, 2:3]; lay = lambda x: np.concatenate([x, x[a]*(1-t)+x[b]*t]); Q, M = lay(out), lay(N); M /= np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9); skin_, go, F = lay(P), lay(w), np.concatenate([np.asarray(x) for x in tris])
    at = np.unique(F); own = (np.r_[np.arange(len(P)), a][at], np.r_[np.arange(len(P)), b][at], np.r_[np.zeros(len(P)), t[:, 0]][at]); to = np.full(len(Q), -1); to[at] = np.arange(len(at)); F = to[F]; Q, M, skin_, go = Q[at], M[at], skin_[at], go[at]; n = len(Q)
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = E[:, 0]*n+E[:, 1]; rim = E[~np.isin(key, E[:, 1]*n+E[:, 0])]; edge = np.zeros(n, bool); edge[rim] = True
    a, b = np.r_[rim[:, 0], rim[:, 1]], np.r_[rim[:, 1], rim[:, 0]]
    line = _even(Q, (a, b), 30, edge*1.); Q = np.where(edge[:, None], line, Q); pr = _beside(F, n); m = _rows(_even(kit._normals(Q, F), pr, 2)); less = np.minimum(thick*k, np.maximum(((Q-skin_)*M).sum(1)-.0008*k, .0012*k))      # inwards from the cloth itself, not from the skin: in a fold they look different ways
    near, deep = edge.copy(), np.zeros(n)
    for i in range(4): x = near.copy(); np.logical_or.at(x, pr[0], near[pr[1]]); deep[x & ~near] = i+1; near = x
    inner = Q-m*less[:, None]; waist = go[:, [i for i, q in enumerate(names) if q in ('hips', 'spine', 'spine.1')]].sum(1) > .5; near &= ~(waist & (deep > 2)); inner += (skin_-inner)*np.where(waist, np.array([0, .4, 1.02, 1.02, 1.02])[deep.astype(int)], np.array([0, 0, .15, .55, 1.02])[deep.astype(int)])[:, None]      # it runs in to the skin, or one looks through the sleeve and out behind it
    # the hem is round: a middle row stands out a little
    r = np.unique(rim); mid = np.full(n, -1); mid[r] = 2*n+np.arange(len(r)); d = np.zeros((n, 3)); lone = np.zeros(n); g = F[edge[F].any(1)]; c = Q[g].mean(1)
    for q in range(3): np.add.at(d, g[:, q], Q[g[:, q]]-c); np.add.at(lone, g[:, q], 1)
    d = d/np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); R = (Q[r]+inner[r])/2+d[r]*less[r, None]*.5; A = np.concatenate([Q, inner, R]); a, b = rim[:, 0], rim[:, 1]; ma, mb = mid[a], mid[b]
    F2 = np.concatenate([F, F[near[F].all(1)][:, ::-1]+n, np.stack([b, a, ma], 1), np.stack([b, ma, mb], 1), np.stack([mb, ma, a+n], 1), np.stack([mb, a+n, b+n], 1)]); o = kit.mesh(name, _kit(A), F2, mat, 180); o.worked = True
    low = go[:, [i for i, q in enumerate(names) if _side(q).split('.')[0] in ('hips', 'hip', 'knee')]].sum(1) > .6
    if low.sum() > 50: NOW.setdefault('laps', []).append((Q[low][::2], go[low][::2]))
    hemmed = np.zeros(n); hemmed[r] = 1.; pr = _beside(F, n); hemmed = _even(hemmed, pr, 3); kit.paint(o, 'edge', np.concatenate([hemmed, hemmed*0, np.ones(len(r))*.8]))
    if hide:
        # what was put on before gives way under this: close to the skin just inside the hem, and left out further in. Or trousers come through a shirt when he kneels
        deep_ = sum((~_near_rim(field, pairs, q)).astype('f8') for q in (0, 1))/2; far = ~_near_rim(field, pairs, 2)
        for p, (a_, b_, t_), low_, r_ in NOW.setdefault('garments', []):
            give = .9*(deep_[a_]*(1-t_)+deep_[b_]*t_); gone = far[a_] & far[b_]; g = np.concatenate([give, give, give[r_]])[:, None]; g_ = np.concatenate([gone, gone, gone[r_]]); X = _own(p.P); base = np.concatenate([low_, low_, low_[r_]]); p.P = _kit(X+(base-X)*g); p.F = p.F[~g_[p.F].all(1)]
        NOW['garments'].append((o, own, skin_, r))
    if hide: NOW['worn'] = worn = np.maximum(NOW.get('worn', -np.inf), field); NOW.setdefault('hidden', np.zeros(len(P), bool)); NOW['hidden'] |= (worn > 0) & np.where(w[:, [i for i, q in enumerate(names) if q in ('hips', 'spine', 'spine.1')]].sum(1) > .3, ~_near_rim(worn, pairs, 3), ~_near_rim(worn, pairs, 5)); _bare()      # where shirt and trousers overlap their hems are no way out
    return o
def skirt(name, mat, top=None, bottom=.45, wide=.10, folds=.02, gap=.008, thick=.005):
    """cloth that hangs round both legs: a skirt, a gown, the lower part of a coat or a robe. top, bottom: metres above the ground, the waist if there is no top. wide: metres that it stands out more at its hem. folds: how deep they are at the hem"""
    import kit
    if 'w' not in NOW: raise ValueError(f'skirt("{name}"): it hangs on a human(), so make one first')
    P, T, w, k, names, J = NOW['P'], NOW['T'], NOW['w'], NOW['k'], NOW['names'], NOW['J']; top = float(J['spine'][1]+.04*k if top is None else top); bottom = float(bottom)
    if not 0 <= bottom < top-.05*k or top > J['neck'][1]: raise ValueError(f'skirt("{name}"): it goes from its top down to its bottom, below the neck and above the ground, not from {top:.2f} to {bottom:.2f} m')
    arm = w[:, [i for i, n in enumerate(names) if _side(n).split('.')[0] in ('shoulder', 'elbow', 'hand', *FINGERS)]].sum(1) > .5; body = P[~arm]; under = NOW.setdefault('cover', np.zeros(len(P))); body = body+kit._normals(P, T)[~arm]*under[~arm, None]
    rows, round_ = max(4, int(round((top-bottom)/(.011*k)/4))*4), 160; Y = np.linspace(top, bottom, rows+1); a = np.linspace(0, 2*np.pi, round_, endpoint=False); D = np.stack([np.sin(a), np.cos(a)], 1); C, R = np.zeros((rows+1, 2)), np.zeros((rows+1, round_)); lean = np.cos(a[:, None]-a[None]); lean[lean < .15] = np.nan
    for i, y in enumerate(Y):
        q = body[np.abs(body[:, 1]-y) < .02*k][:, [0, 2]]; C[i] = (0, (q[:, 1].max()+q[:, 1].min())/2)
    C = np.stack([np.zeros(rows+1), np.polyval(np.polyfit(Y, C[:, 1], 2), Y)], 1)
    for i, y in enumerate(Y): q = body[np.abs(body[:, 1]-y) < .02*k][:, [0, 2]]-C[i]; h = (q @ D.T).max(0); R[i] = np.nanmin(np.where(np.isnan(lean), np.nan, h[None]/lean), 1)
    R = np.maximum.accumulate(R, 0)+gap*k; d = ((top-Y)/(top-bottom))[:, None]      # it hangs from where the body is widest
    for _ in range(6): R[1:-1] = np.maximum(R[1:-1], (R[:-2]+R[2:])/2)
    s = kit.seed_of(name) % 97; rng = np.random.default_rng(s); bend = a+.35*np.sin(a+rng.uniform(0, 6))+.18*np.sin(2*a+rng.uniform(0, 6)); many = max(5, round(float(R[-1].mean())*2*np.pi/k/.13)); wave = .5+.5*np.cos(many*bend[None]+.5*np.sin(3*d+rng.uniform(0, 6))); wave = wave**1.4*(.7+.3*np.sin(3*a+rng.uniform(0, 6)))[None]
    R = R+float(wide)*k*d**1.2+float(folds)*k*2*(wave-.3)*_soft(d, .02, .75)*(1+0*R)+.004*k*kit.noise(np.stack([np.broadcast_to(np.sin(a)*2, R.shape), np.broadcast_to(np.cos(a)*2, R.shape), np.broadcast_to(Y[:, None]*5, R.shape)], -1), 1., 2, s)*d
    lay = lambda R, drop=0.: np.stack([R*D[:, 0]+C[:, :1], np.broadcast_to(Y[:, None]+drop, R.shape), R*D[:, 1]+C[:, 1:]], -1); A = np.concatenate([lay(R), lay((R-(thick+.022*_soft(Y[:, None]-bottom, .01*k, .12*k))*k)*(1-.75*_soft(Y[:, None], bottom+.10*(top-bottom), bottom+.5*(top-bottom))))[::-1]]); A = np.concatenate([A, A[:1]]); n = len(A)-1      # down outside, up inside, where it stays clear of the outside when that bends, and higher up it runs in to the body
    def faces(step):
        i = [*range(0, rows+1, step), *range(rows+1, n, step)]; i += [] if i[-1] == n-1 else [n-1]; j = np.arange(0, round_, step); q = []
        for u, v in zip(i, i[1:]+[0]): q.append(np.stack([u*round_+j, v*round_+j, v*round_+(j+step) % round_, u*round_+(j+step) % round_], 1))
        return _tri(np.concatenate(q))
    o = kit.mesh(name, _kit(A[:n].reshape(-1, 3)), faces(1), mat, 180); o.worked = True; o.light = faces(4); hem = np.zeros((n, round_)); hem[[rows, rows+1]] = 1; hem[[rows-1, rows+2]] = .5; kit.paint(o, 'edge', hem.ravel()); dark = np.zeros((n, round_)); dark[rows+3:] = np.linspace(.2, 1, n-rows-3)[:, None]; kit.paint(o, 'cavity', dark.ravel())
    NOW.setdefault('hidden', np.zeros(len(P), bool)); NOW['hidden'] |= ~arm & (P[:, 1] < top-.05*k) & (P[:, 1] > bottom+.16*k); _bare(); i = np.clip(np.round((top-P[:, 1])/(top-bottom)*rows), 0, rows).astype(int); q = P[:, [0, 2]]-C[i]; stands = R[i, np.round(np.arctan2(q[:, 0], q[:, 1])/(2*np.pi)*round_).astype(int) % round_]-np.linalg.norm(q, axis=1)
    few = A[:rows+1:3, ::4].reshape(-1, 3); near = np.nonzero(~arm)[0][::3]; at = np.concatenate([near[((q[:, None]-P[near][None])**2).sum(2).argmin(1)] for q in np.array_split(few, 12)]); m = len(few)//(round_//4); at = w[at].reshape(m, round_//4, -1)
    for s_ in 'LR':      # a file holds four joints a corner, and a skirt needs no more: a thigh counts as one, and it doesn't turn with it
        for q in ('hip', 'hip.twist'):
            if f'hip.twist1.{s_}' in names and f'{q}.{s_}' in names: i_, to = names.index(f'{q}.{s_}'), names.index(f'hip.twist1.{s_}'); at[..., to] += at[..., i_]; at[..., i_] = 0
    line = Y[::3][:m]; waist = J['spine'][1]+.04*k; low = 1-_soft(line, waist, waist+.08*k)[:, None]      # what lies on the trunk above the waist bows with the back
    for q in names:
        if q in ('spine.1', 'spine.2', 'chest'): i_, to = names.index(q), names.index('spine'); at[..., to] += at[..., i_]*low; at[..., i_] *= 1-low
    for t in range(24):      # one cloth between two legs, and at the waist it stays with the body
        if t == 4: held = at.copy()
        at = (at+np.roll(at, 1, 1)+np.roll(at, -1, 1)+np.concatenate([at[:1], at[:-1]])+np.concatenate([at[1:], at[-1:]]))/5
    at = held+(at-held)*_soft((min(top, waist)-line)/k, .06, .20)[:, None, None]
    # the figure takes the same, so the hands that were laid on it lie on it
    u = np.minimum(np.arange(rows+1)/3, m-1); r = np.minimum(u.astype(int), m-2); wide_ = at[r]+(at[r+1]-at[r])*(u-r)[:, None, None]; u = np.arange(round_)/4; r = u.astype(int); wide_ = wide_[:, r]+(wide_[:, (r+1) % at.shape[1]]-wide_[:, r])*(u-r)[None, :, None]
    NOW.setdefault('laps', []).append((A[:rows+1, ::2].reshape(-1, 3), wide_[:, ::2].reshape(-1, wide_.shape[-1])))
    # the lining goes with the cloth straight before or behind it, not with the cloth further out: or where one thigh is raised it would come through
    use = np.nonzero(wide_.any((0, 1)))[0]; line_ = np.zeros_like(wide_); c = np.cos(a); ahead = _soft(c, -.35, .35)[:, None]; fore, back = np.nonzero(c > -1e-9)[0], np.nonzero(c < 1e-9)[0]
    for i in range(rows+1):
        x, to = A[i, :, 0], A[n-1-i, :, 0]; f, b = fore[np.argsort(x[fore], kind='stable')], back[np.argsort(x[back], kind='stable')]
        for q in use: line_[i, :, q] = np.interp(to, x[f], wide_[i, f, q])*ahead[:, 0]+np.interp(to, x[b], wide_[i, b, q])*(1-ahead[:, 0])
    wide_ = np.concatenate([wide_, line_[::-1]]).reshape(n*round_, -1); most = np.argsort(-wide_, 1, kind='stable')[:, :4]; much = np.take_along_axis(wide_, most, 1); o.hang = (most, much/much.sum(1, keepdims=True))
    NOW['cover'] = np.where(~arm & (P[:, 1] < top+.02*k) & (P[:, 1] > top-.35*k), np.maximum(under, np.clip(stands, 0, .08*k)+.002*k), under)      # so that a shirt lies over it
    return o
def _near_rim(field, pairs, rings):
    out = field <= 0; a, b = pairs
    for _ in range(rings): x = out.copy(); np.logical_or.at(x, a, out[b]); out = x
    return out
def _bare():
    """the skin without what lies under clothes"""
    import kit
    o = next((p for p in kit.PARTS if len(p.P) == len(NOW['P']) and p.joint is None and 'scalp' in p.masks), None)
    if o is None: return
    o.F = np.asarray(NOW['T'], 'i8')[~NOW['hidden'][NOW['T']].all(1)]; o.light = NOW['light'][~NOW['hidden'][NOW['light']].all(1)]
    # at the waist a wide triangle still reaches from the bare belly down under the cloth, and would cut through its crease when he sits. So its hidden end lies deeper
    middle = NOW['w'][:, [i for i, q in enumerate(NOW['names']) if q in ('hips', 'spine', 'spine.1')]].sum(1) > .5; worn, pairs = NOW.get('worn', NOW['hidden']-.5), _beside(NOW['T'], len(NOW['P']))
    deep = middle*(.010*~_near_rim(worn, pairs, 1)+.008*~_near_rim(worn, pairs, 2)); more = np.maximum(deep-NOW.get('sunk', 0), 0); NOW['sunk'] = NOW.get('sunk', 0)+more
    o.P = o.P-_kit(kit._normals(NOW['P'], NOW['T']))*(NOW['k']*more)[:, None]
def hair(name, mat, long=.06, comb='back', many=None, wide=None, lift=.004, wild=.35, part=0., where=None, seed=1):
    """locks of hair on the head of a human(): ribbons that lie over each other along the skull, thicker in the middle and pointed at their ends. mat: a material whose name begins with hair, or several, for locks that differ.
    long: metres. comb: 'back', 'ahead', 'down', 'up', or 'tied' into a knot at the back. wild: 0 combed, 1 every way. part: metres from the middle where it is parted, with comb='down'. where: f(P), above 0 where it grows"""
    import kit
    if 'w' not in NOW: raise ValueError(f'hair("{name}"): it grows on a human(), so make one first')
    if comb not in ('back', 'ahead', 'down', 'up', 'tied'): raise ValueError(f'hair("{name}"): comb is back, ahead, down, up or tied, not {comb!r}')
    if comb == 'tied': long = .10; wild = wild*.4      # each strand is as long as it is far to the knot
    mats = list(mat) if isinstance(mat, (list, tuple)) else [mat]
    for m in mats:
        if not m.name.lower().startswith('hair'): raise ValueError(f'hair("{name}"): the engine lights hair by the name of its material, so call it "hair" or "hair light", not "{m.name}"')
    P, T, k, J = NOW['P'], NOW['T'], NOW['k'], NOW['J']; short = many is None and wide is None and where is None and comb != 'up'; rng = np.random.default_rng(int(seed)); N = kit._normals(P, T); grows = _FORM['marks']['scalp'] if where is None else np.asarray(where(_kit(P)), 'f8').reshape(-1)
    skin = next((o for o in kit.PARTS if len(o.P) == len(P) and 'scalp' in o.masks), None)
    if skin is not None and 'hairs' in skin.masks and len(grows) == len(P): kit.paint(skin, 'hairs', np.maximum(skin.masks['hairs'], _soft(grows+.16*kit.noise(P/k, 90., 2, 5), .25, .85)))      # their feet: between them no bare skin shines through
    F = T[(grows[T].mean(1) > .30)]; g = grows[F].mean(1); size = np.linalg.norm(np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]]), axis=1)*np.clip(g, 0, 1)
    if not len(F): raise ValueError(f'hair("{name}"): it grows nowhere')
    steps = int(np.clip(round(long/.017), 3, 9)); many = int(many or (12000 if short else 20000)/steps/2); f = F[rng.choice(len(F), many, p=size/size.sum())]; b = rng.dirichlet((1, 1, 1), many)[:, :, None]; p = (P[f]*b).sum(1); n = _rows((N[f]*b).sum(1)); full = np.clip((grows[f]*b[:, :, 0]).sum(1), .3, 1)
    head = J['head']; near = np.nonzero((np.linalg.norm(P-head, axis=1) < (.24*k+long))[:])[0]; near = near[near < NOW['few'][0].shape[0]*1] if long > .12 else near[NOW['w'][near][:, [NOW['names'].index('head')]].ravel() > .2]; Q, M = P[near].astype('f4'), N[near].astype('f4')
    back = np.nonzero((grows > .5) & (np.abs(P[:, 1]-J['head'][1]-.055*k) < .02*k))[0]; knot = P[back[P[back, 2].argmin()]]*[0, 1, 1]; top = p[np.argmax(p[:, 1])]; crown = np.array([0, P[grows > .5][:, 1].max(), head[2]-.03*k]); drop = np.array([0, -1., 0]); order = np.argsort(p[:, 1]); lay = np.empty(many); lay[order] = np.linspace(0, 1, many)      # what grows higher lies over the lower
    def flow(p, n):
        away = p-crown; ways = {'back': np.array([0, .10, -1.])+away*np.array([4., 0, 0])/k*.6+(drop*3-np.array([0, 0, -.8]))*_soft(head[2]-p[:, 2], .01*k, .075*k)[:, None], 'ahead': np.array([0, .1, 1.])+away*np.array([4., 0, 0])/k*.6, 'down': drop+np.stack([np.sign(p[:, 0]-part*k)*np.clip(1.6-np.abs(p[:, 0]-part*k)/k*14, 0, 1.6), 0*p[:, 0], -.25+0*p[:, 0]], 1), 'up': n*1.2+np.array([0, .9, -.2]), 'tied': _rows(knot-p)+_soft(p[:, 2], head[2]-.02*k, head[2]+.06*k)[:, None]*np.array([0, .9, 0])}
        d = np.broadcast_to(ways[comb], p.shape); return _rows(d-n*((d*n).sum(1, keepdims=True))*(0 if comb == 'up' else 1)) if comb == 'up' else _rows(_rows(d-n*(d*n).sum(1, keepdims=True))+drop*(0 if comb == 'tied' else .12))
    def hang(q): return drop if comb != 'back' else _rows(drop+np.stack([-q[:, 0]/k*9, 0*q[:, 0], np.clip((head[2]-.05*k-q[:, 2])/k*6, -.6, .6)], 1))      # combed back it gathers behind the neck
    thin = wide is None; wide = .0017 if thin else wide; flat = wide < .012; step_ = long*k/steps*rng.uniform(.65, 1.12, many)[:, None]*(.55+.45*full[:, None]); turn = rng.normal(0, 1, (many, 3))*wild*.55; bend = rng.normal(0, 1, (many, 3))*wild*.30; rows = [p-n*.0015*k]; ups = [n]; d = _rows(flow(p, n)+turn-n*(turn*n).sum(1, keepdims=True)); high = (lift*(.35+1.3*lay)+.0012)*k
    loose_ = np.zeros(many, bool)
    if comb == 'tied': step_ = np.linalg.norm(knot-p, axis=1)[:, None]*1.22/steps*rng.uniform(.97, 1.04, many)[:, None]
    for i in range(steps):
        if comb == 'tied': step_ = np.minimum(step_, np.linalg.norm(knot-rows[-1], axis=1)[:, None]*.9)
        q = rows[-1]+d*step_; j = np.empty(many, int)
        for a in range(0, many, 256): j[a:a+256] = ((q[a:a+256, None].astype('f4')-Q[None])**2).sum(2).argmin(1)
        m = M[j].astype('f8'); out = ((q-Q[j])*m).sum(1); want = high*min(1, (i+1)/1.6)*(1-.55*(i+1)/steps); free = out > .03*k; loose_ |= free & (q[:, 2] > head[2]-.045*k) & (comb == 'back'); push = np.where(free, 0, np.maximum(want-out, 0) if comb == 'up' else np.clip(want-out, -.35*step_[:, 0], None)); q = q+m*push[:, None]; rows.append(q); ups.append(_rows(ups[-1]*.3+m*.7))
        d = _rows(q-rows[-2]); d = _rows(d*.55+np.where(free[:, None], hang(q), flow(q, m))*.45+bend*.35)
    if thin and comb != 'down' and 'eye.L' in J: q = (np.stack(rows, 1)-(J['eye.L']+J['eye.R'])/2)/k; loose_ |= ((np.abs(q[..., 0]) > .066) & (np.abs(q[..., 1]+.022) < .042) & (q[..., 2] > -.125) & (q[..., 2] < -.078)).any(1)      # none over an ear
    good = ~loose_; many = int(good.sum()); full = full[good]      # what springs off over an ear is combed away
    L, U = np.stack(rows, 1)[good], np.stack(ups, 1)[good]; D = np.gradient(L, axis=1); D /= np.maximum(np.linalg.norm(D, axis=2, keepdims=True), 1e-9); S = np.cross(D, U); S /= np.maximum(np.linalg.norm(S, axis=2, keepdims=True), 1e-9); U = np.cross(S, D); u = np.linspace(0, 1, steps+1); w = wide*k*np.where(u < .3, (.3 if thin else .62)+(.7 if thin else .38)*u/.3, np.clip((1-u)/.7, 0, 1)**.62)[None, :, None]*rng.uniform(.6, 1.25, many)[:, None, None]*((.2+.8*full if thin else .55+.45*full)[:, None, None])
    if thin: w = np.minimum(w, np.linalg.norm(np.diff(L, axis=1), axis=2).min(1)[:, None, None]/18)      # the engine draws ribbons nine times as long as wide as fine hair
    roll = rng.normal(0, .35, many)[:, None, None]; S, U = S*np.cos(roll)+U*np.sin(roll), U*np.cos(roll)-S*np.sin(roll); A = np.stack([L-S*w/2, L+S*w/2] if flat else [L-S*w/2-U*w*.10, L+U*w*.14, L+S*w/2-U*w*.10], 2); c = A.shape[2]; uv = np.stack([np.broadcast_to(np.linspace(0, 1, c), (steps+1, c)), np.broadcast_to(u[:, None], (steps+1, c))], -1); at = np.arange((steps+1)*c).reshape(-1, c); q = np.concatenate([np.stack([at[:-1, c], at[:-1, c+1], at[1:, c+1], at[1:, c]], 1) for c in range(c-1)]); q = _tri(q)
    made = []
    for i, m in enumerate(mats):
        g = np.arange(i, many, len(mats)); o = kit.mesh(name if len(mats) == 1 else f'{name} {i+1}', _kit(A[g].reshape(-1, 3)), np.concatenate([q+c*at.size for c in range(len(g))]), m, 180); o.strand = np.tile(uv.reshape(-1, 2), (len(g), 1)); o.worked = True; kit.hold(o, 'head'); made.append(o)
    if short:      # new hair at its edge and round the ears, where long strands only begin: without it the paint under them looks like a cap
        many = 2200; edge = T[grows[T].mean(1) > .05]; g = grows[edge].mean(1); size = np.linalg.norm(np.cross(P[edge[:, 1]]-P[edge[:, 0]], P[edge[:, 2]]-P[edge[:, 0]]), axis=1); mid = P[edge].mean(1); ear = _soft(head[1]+.10*k-mid[:, 1], 0, .03*k)*_soft(np.abs(mid[:, 0]), .045*k, .06*k); much = size*np.clip(g*1.6, 0, 1)**1.3*np.maximum(np.maximum(1-_soft(g, .55, 1.), ear), _soft(_even(1.-grows, _beside(T, len(P)), 12)[edge].mean(1), .02, .30)*.9)
        f = edge[rng.choice(len(edge), many, p=much/much.sum())]; b = rng.dirichlet((1, 1, 1), many)[:, :, None]; p, n = (P[f]*b).sum(1), _rows((N[f]*b).sum(1)); d = _rows(flow(p, n)+rng.normal(0, .30, (many, 3))); d = _rows(d-n*(d*n).sum(1, keepdims=True)); l = (min(long, .02)*k*rng.uniform(.5, 1.05, many)*np.clip((grows[f]*b[:, :, 0]).sum(1)*1.5, .45, 1))[:, None]
        L = np.stack([p-n*.0004*k, p+d*l*.5+n*.0016*k, p+d*l+n*.0022*k], 1); S = np.cross(d, n)[:, None]*np.array([.0004, .00055, .00012])[None, :, None]*k; A = np.stack([L-S/2, L+S/2], 2).reshape(-1, 6, 3); q = np.array([[0, 1, 3], [0, 3, 2], [2, 3, 5], [2, 5, 4]])
        if 'eye.L' in J: x = (L-(J['eye.L']+J['eye.R'])/2)/k; A = A[~((np.abs(x[..., 0]) > .068) & (np.abs(x[..., 1]+.024) < .040) & (x[..., 2] < -.070) & (x[..., 2] > -.125)).any(1)]; many = len(A)      # none over an ear
        o = kit.mesh(f'{name} at the edge', _kit(A.reshape(-1, 3)), (np.arange(many)[:, None, None]*6+q[None]).reshape(-1, 3), mats[0], 180); o.strand = np.tile([[0, 0], [1, 0], [0, .5], [1, .5], [0, 1], [1, 1]], (many, 1)); o.worked = True; kit.hold(o, 'head'); made.append(o)
    if comb == 'tied':      # and the knot: hair wound round itself
        way = _unit(np.array([0, .30, -1.])); u, v = np.array([1., 0, 0]), np.cross(way, [1., 0, 0]); mid = knot+way*.019*k; size = np.array([.037, .034, .027])*k; a, b = np.meshgrid(np.linspace(0, 2*np.pi, 25)[:-1], np.linspace(.02, np.pi-.02, 13)); ball = lambda a, b, r: mid+r*(np.multiply.outer(np.cos(a)*np.sin(b)*size[0], u)+np.multiply.outer(np.sin(a)*np.sin(b)*size[1], v)+np.multiply.outer(np.cos(b)*size[2], way))
        q = np.arange(13*24).reshape(13, 24); q = np.stack([q[:-1], np.roll(q, -1, 1)[:-1], np.roll(q, -1, 1)[1:], q[1:]], -1).reshape(-1, 4); q = _tri(q); X = ball(a, b, .93).reshape(-1, 3); q = q if ((np.cross(X[q[:, 1]]-X[q[:, 0]], X[q[:, 2]]-X[q[:, 0]])*(X[q[:, 0]]-mid)).sum() > 0) else q[:, ::-1]
        o = kit.mesh(f'{name} knot', _kit(X), q, kit.material(f'knot of {name}', mats[0].base, 'plain', 1., var=.1), 180); kit.hold(o, 'head'); made.append(o); many = 420; t = np.linspace(0, 1, 7)
        a0, b0, turns = rng.uniform(0, 2*np.pi, many)[:, None], np.arccos(rng.uniform(-.9, .98, many))[:, None], rng.uniform(1.4, 2.4, many)[:, None]; a, b = a0+turns*t, np.clip(b0+rng.uniform(-.45, .45, many)[:, None]*t, .05, 3.05); L = ball(a, b, 1.+rng.uniform(-.03, .05, many)[:, None, None]*np.sin(np.pi*t)[None, :, None]-.03*np.abs(2*t-1)[None, :, None]); U = _rows((L-mid).reshape(-1, 3)).reshape(L.shape); D = np.gradient(L, axis=1); S = _rows(np.cross(D, U).reshape(-1, 3)).reshape(L.shape)*(.0013*k*(np.sin(np.pi*np.clip(t, .06, .94))**.5))[None, :, None]
        A = np.stack([L-S/2, L+S/2], 2); at = np.arange(14).reshape(7, 2); q = np.concatenate([np.stack([at[:-1, 0], at[:-1, 1], at[1:, 1]], 1), np.stack([at[:-1, 0], at[1:, 1], at[1:, 0]], 1)])
        for i, m in enumerate(mats): g = np.arange(i, many, len(mats)); o = kit.mesh(f'{name} knot {i+1}', _kit(A[g].reshape(-1, 3)), (np.arange(len(g))[:, None, None]*14+q[None]).reshape(-1, 3), m, 180); o.strand = np.tile(np.stack([np.tile([0, 1.], 7), np.repeat(t, 2)], 1), (len(g), 1)); o.worked = True; kit.hold(o, 'head'); made.append(o)
    return made[0] if len(made) == 1 else made
def _rows(a): return a/np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
