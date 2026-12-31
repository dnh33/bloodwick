"""Surfaces that repeat without a seam, for orc make. A script says `from kit import *` and gives a Sheet back from surface().
Whatever is done to a sheet goes out on one side and comes in on the other. Metres, x to the right, y up."""
import math
import numpy as np

SIDE = [2048]            # points along one side: orc make sets it


def step(x, a, b): x = np.clip((x-a)/(b-a), 0, 1); return x*x*(3-2*x)
def _seen(c): c = c.lstrip('#'); c = ''.join(k*2 for k in c) if len(c) == 3 else c; return np.array([int(c[i:i+2], 16)/255 for i in (0, 2, 4)], 'f')


class Sheet:
    """`metres` wide and high. high: metres that each point stands out. rgb: as one sees it. rough, metal: 0 to 1. shut: 0 to 1, darker in there than its shape alone says"""
    def __init__(self, metres=2.4, color='#8C8A84', rough=.8, metal=0., seed=0):
        if not .05 <= float(metres) <= 20: raise ValueError(f'a sheet is .05 to 20 metres wide, not {metres}')
        n = self.n = SIDE[0]; self.metres, self.seed, self.dot = float(metres), int(seed), float(metres)/n; self._k = 0; self._cuts = ({0}, {0})
        full = lambda v: np.full((n, n), v, 'f')
        self.high, self.rough, self.metal, self.shut = full(0), full(rough), full(metal), full(0)
        self.rgb = np.empty((n, n, 3), 'f'); self.rgb[:] = _seen(color)
        a = (np.arange(n, dtype='f')+.5)*self.dot; self.X, self.Y = np.broadcast_to(a, (n, n)), np.broadcast_to(a[::-1, None], (n, n))

    def chance(self, seed=None):
        """a source of chance: its own for each call, or the one of this number"""
        self._k += 1; return np.random.default_rng([self.seed, 1, self._k] if seed is None else [self.seed, 2, int(seed)])

    # ---------- fields: one number for each point
    def clouds(self, wide, octaves=5, stretch=(1, 1), fade=.55, seed=None):
        """from about -1 to 1, in patches so many metres wide, each octave half as wide as the one before. stretch: longer that way, (12, 1) for grain that lies"""
        g, out, amp, all_ = self.chance(seed), np.zeros((self.n, self.n), 'f'), 1., 0.
        for k in range(octaves):
            many = [max(3 if s == 1 else 1, round(self.metres/(wide*s)*2**k)) for s in stretch]; size = [self.metres/m/self.dot for m in many]; own = np.random.default_rng(g.integers(1 << 60))
            all_ += amp*amp
            if min(size) >= 1.4: out += amp*self._even(own.uniform(-1, 1, many[::-1]).astype('f'))
            amp *= fade
        return out*(1.25/math.sqrt(all_))

    def sand(self, seed=None):
        """the finest there is, one number for each point: about -1 to 1. It is what keeps a surface sharp when one stands before it"""
        f = self.chance(seed).normal(0, .5, (self.n, self.n)).astype('f'); return f*.8+(np.roll(f, 1, 0)+np.roll(f, 1, 1))*.35

    def _even(self, A):
        """smooth between the numbers of a small table, and round its edges"""
        for axis in (0, 1):
            m = A.shape[axis]; at = (np.arange(self.n)+.5)*m/self.n; i = np.floor(at).astype('i8'); t = (at-i).astype('f'); shape = (-1, 1) if axis == 0 else (1, -1)
            w = ((1-t)**3/6, (3*t**3-6*t*t+4)/6, (-3*t**3+3*t*t+3*t+1)/6, t**3/6); A = sum(np.take(A, (i+j-1) % m, axis)*w[j].reshape(shape) for j in range(4))
        return A

    def blur(self, f, metres, down=0.):
        """soft over so many metres; down: and drawn downwards over so many, as water draws dirt"""
        F = np.fft.rfft2(np.asarray(f, 'f')); y, x = np.fft.fftfreq(self.n)[:, None], np.fft.rfftfreq(self.n)[None]; s = metres/self.dot
        F *= np.exp(-2*(math.pi*s)**2*(x*x+y*y)).astype('f')
        if down: F *= (1/(1+2j*math.pi*y*down/self.dot)).astype('F')
        return np.fft.irfft2(F, (self.n, self.n)).astype('f')

    def bend(self, f, dx, dy):
        """the field f, each point taken from dx and dy metres further on: bent, torn, drawn out"""
        n = self.n; i = np.arange(n, dtype='f'); x, y = i[None]+dx/self.dot, i[:, None]-dy/self.dot; a, b = np.floor(x), np.floor(y); u, v = x-a, y-b; a, b = a.astype('i4') % n, b.astype('i4') % n; c, d = (a+1) % n, (b+1) % n; g = np.asarray(f, 'f').ravel()
        return (g[b*n+a]*(1-u)+g[b*n+c]*u)*(1-v)+(g[d*n+a]*(1-u)+g[d*n+c]*u)*v

    def _box(self, x0, y0, x1, y1):
        """the points between, round the edges: how to reach them, and where they are"""
        a, b = [np.arange(math.floor(p/self.dot-.5), math.ceil(q/self.dot+.5)+1) for p, q in ((x0, x1), (y0, y1))]; a, b = a[:self.n], b[:self.n]
        return np.ix_((self.n-1-b) % self.n, a % self.n), ((a+.5)*self.dot).astype('f')[None], ((b+.5)*self.dot).astype('f')[:, None]

    def pits(self, many, size, where=None, few=2.2, uneven=.3, long=1., seed=None):
        """hollows strewn about, so many a square metre: how deep each point lies in one, in metres, 0 beside them. size: (smallest, largest) radius, and there are far more small ones. where: a field, 0 to 1, of how likely they are there"""
        g, out = self.chance(seed), np.zeros((self.n, self.n), 'f'); m = int(g.poisson(many*self.metres**2)); at, r, p = g.uniform(0, self.metres, (m, 2)), size[0]*(1-g.uniform(0, 1, m)*(1-(size[0]/size[1])**few))**(-1/few), g.uniform(0, 1, (m, 6))
        if where is not None: i = np.minimum((at/self.dot).astype(int), self.n-1); keep = where[self.n-1-i[:, 1], i[:, 0]] > p[:, 0]; at, r, p = at[keep], r[keep], p[keep]
        for (x, y), r, q in zip(at.tolist(), r.tolist(), p.tolist()):
            e = r*(1+uneven)*long+self.dot; ij, u, v = self._box(x-e, y-e, x+e, y+e); u, v = u-x, v-y; k = np.hypot(u/long, v)/r
            if r > 1.5*self.dot: w = np.arctan2(v, u); k = k/(1+uneven*(.55*np.sin(2*w+6.3*q[1])+.3*np.sin(3*w+6.3*q[2])+.15*np.sin(5*w+6.3*q[3])))
            out[ij] = np.maximum(out[ij], r*(.5+.5*q[4])*np.clip(1-k*k, 0, 1)**.7)
        return out

    def lines(self, many, long, wide, wander=.0, way=None, seed=None):
        """scratches and cracks, so many a square metre: 0 to 1, how much of each point one covers. long: (shortest, longest). wander: 0 straight, 1 a crack. way: radians from lying flat, or any"""
        g, out = self.chance(seed), np.zeros((self.n, self.n), 'f')
        for _ in range(int(g.poisson(many*self.metres**2))):
            l = g.uniform(*long); piece = max(.007 if wander else l/6, 2*self.dot); m = max(3, int(l/piece)); a = g.uniform(0, 2*math.pi) if way is None else way+g.normal(0, .12)
            if wander: turns = np.cumsum(g.normal(0, .16*wander, m))+g.normal(0, .35*wander, m); a = a+turns-turns.mean()
            else: a = a+g.normal(0, .02)*np.linspace(-1, 1, m)
            P = np.concatenate([np.zeros((1, 2)), np.cumsum(np.stack([np.cos(a), np.sin(a)], -1)*piece*np.ones((m, 1)), 0)])+g.uniform(0, self.metres, 2); w = wide*np.sin(np.linspace(.12, math.pi-.05, m+1))**.6*g.uniform(.6, 1.2, m+1)
            for p, q, s, t in zip(P, P[1:], w, w[1:]):
                e = (s+t)/2+self.dot; ij, u, v = self._box(min(p[0], q[0])-e, min(p[1], q[1])-e, max(p[0], q[0])+e, max(p[1], q[1])+e); d = q-p; k = np.clip(((u-p[0])*d[0]+(v-p[1])*d[1])/(d @ d), 0, 1); h = (s+(t-s)*k)/2
                out[ij] = np.maximum(out[ij], np.clip((h-np.hypot(u-p[0]-k*d[0], v-p[1]-k*d[1]))/self.dot+.5, 0, 1)*np.minimum(1, 2*h/self.dot))
        return out

    def blocks(self, wide, tall, shift=.5, uneven=0., seed=None):
        """laid in rows: how many metres each point is from the nearest edge of its block, and four numbers from 0 to 1 that are the block's own. wide, tall: about, for they come out even. shift: how far each row is moved on, as part of a block; None: anyhow. uneven: 0 to .4, how much their widths differ"""
        g, rows, each = self.chance(seed), max(1, round(self.metres/tall)), max(1, round(self.metres/wide)); L = self.metres; r = np.minimum((self.Y[:, 0]/L*rows).astype(int), rows-1); edge = np.empty((self.n, self.n), 'f'); own = np.empty((self.n, self.n, 4), 'f'); x = self.X[0]
        across = np.minimum(self.Y[:, 0]-r*L/rows, (r+1)*L/rows-self.Y[:, 0])
        for k in range(rows):
            cut = (np.arange(each)+(g.uniform() if shift is None else k*shift % 1)+g.uniform(-uneven, uneven, each))*L/each; cut = np.sort(cut % L); i = np.searchsorted(cut, x) % each; left, right = (x-cut[i-1]) % L, (cut[i]-x) % L
            edge[r == k] = np.minimum(left, right) if each > 1 or shift != 0 else 9; own[r == k] = g.uniform(0, 1, (each, 4))[i]
        return np.minimum(edge, across[:, None]), own

    # ---------- what is done with them
    def lay(self, much, color=None, rough=None, metal=None, shut=None):
        """another stuff over it where `much`, a field or a number from 0 to 1, says so"""
        a = np.clip(np.broadcast_to(np.asarray(much, 'f'), (self.n, self.n)), 0, 1)
        if color is not None: self.rgb += (_seen(color)-self.rgb)*a[..., None]
        for f, v in ((self.rough, rough), (self.metal, metal), (self.shut, shut)):
            if v is not None: f += (v-f)*a
        return self

    def tint(self, by):
        """lighter and darker: a field around 0, .1 is a tenth lighter"""
        self.rgb *= (1+np.asarray(by, 'f'))[..., None] if np.ndim(by) else 1+by; return self

    def hollows(self, wide): """how much lower each point lies than what is so many metres around it, in metres; below 0 it stands out"""; return self.blur(self.high, wide)-self.high

    def move(self, right, up):
        """shows another part first: so many metres on"""
        self._cuts = tuple({0} | {(p+by) % self.n for p in c} for c, by in zip(self._cuts, self._shift(right, up))); return self      # a seam goes along, and is looked for there

    def _shift(self, right, up):
        by = (-round(up/self.dot), round(right/self.dot))
        for k in ('high', 'rgb', 'rough', 'metal', 'shut'): setattr(self, k, np.roll(getattr(self, k), by, (0, 1)))
        return by

    def calm(self, wide=.5, much=.6):
        """takes back what is broader than `wide` metres: a large light or dark patch is what tells that a wall repeats"""
        for k in range(3): b = self.blur(self.rgb[..., k], wide/2.5); self.rgb[..., k] -= (b-b.mean())*much
        return self


def _pictures(s):
    """the three pictures of a sheet for the engine, bytes from the top: colour, relief with green up, and open, rough, metal"""
    slope = lambda axis: (np.roll(s.high, -1, axis)-np.roll(s.high, 1, axis))/(2*s.dot)
    x, y = -slope(1), slope(0); z = 1/np.sqrt(x*x+y*y+1); relief = np.stack([x*z, y*z, z], -1)*.5+.5
    shut = s.shut.copy()
    for wide in (.003, .012, .04): shut = np.maximum(shut, np.clip(s.hollows(wide)/wide*1.6, 0, .75)) if wide > 1.5*s.dot else shut
    more = np.stack([1-shut, np.clip(s.rough, .05, 1), s.metal], -1)
    out = lambda a: (np.clip(a, 0, 1)*255+.5).astype('u1')
    return {'color': out(s.rgb), 'relief': out(relief), 'surface': out(more)}


# ---------- whole ones, to begin from: each gives a Sheet that a script can go on with
def concrete(metres=2.4, color='#99968E', panels=(1.2, .6), ties=True, boards=None, age=.5, pits=1., seed=0):
    """cast concrete as it comes out of its form. panels: (wide, tall) of a smooth form, with `ties` the holes where it was held, or None for one without an end. boards: how wide they were where the form was made of boards; then there are no panels. age: 0 new, 1 stained, chipped and cracked. pits: 1 usual, 0 none"""
    s = Sheet(metres, color, .82, seed=seed); lit = np.zeros((s.n, s.n), 'f'); rim = np.full((s.n, s.n), 9, 'f')
    wave = s.clouds(.5, 3)*.0035+s.clouds(.05, 3)*.0012; soft = s.clouds(.35, 6); fine = s.clouds(.05, 5, fade=.7); sand = s.sand()*.7+s.clouds(.007, 2, fade=.9)*.5
    if boards:
        # each board stood a little different, and left its grain
        d, own = s.blocks(1.2, boards, None, .3); d = s.bend(d, 0, wave); a, b, c, e = (s.bend(own[..., k], 0, wave) for k in range(4)); rim = d
        grain = s.clouds(.011, 5, (28, 1), .75); knots = s.clouds(.05, 3, (7, 1)); worn = step(s.clouds(.4, 4), -.35, .3)
        s.high += (a-.5)*.0022+(c-.5)*.0014*step(d, .03, 0)+(grain*.00036+knots*.00030)*(.3+.7*worn)*(.5+b)
        lit += (b-.5)*.055+grain*.10*(.3+.7*worn)
        # paste ran into some gaps and stands as a thin fin, other gaps drew it out
        gap = s.clouds(.16, 4, (2, 1)); w = .0016+.0012*np.abs(s.clouds(.03, 3)); fin = np.exp(-(d/w)**2); out_, in_ = step(gap, .1, .55), step(gap, .05, -.4)
        s.high += fin*(out_*.0020*(1+.6*fine)-in_*.0014); lit -= np.exp(-d/.003)*in_*.12; s.shut = np.maximum(s.shut, fin*in_*.35); lit += fin*out_*.07
    elif panels:
        d, own = s.blocks(*panels, 0); d = s.bend(d, wave*.3, wave*.3); rim = np.minimum(rim, d); s.high += (own[..., 0]-.5)*.0012-step(d, .0045, .0015)*.004; s.shut = np.maximum(s.shut, step(d, .004, .0015)*.6); lit += (own[..., 1]-.5)*.10-np.exp(-d/.012)*.09*(1+soft)
        if ties:
            nx, ny = (max(1, round(s.metres/p)) for p in panels); W, H = s.metres/nx, s.metres/ny; u, v = np.abs((s.X % W)-W/2), np.abs((s.Y % H)-H/2); k = np.hypot(u-W*.29, v-H*.25)+s.clouds(.02, 3)*.0012
            s.high -= step(k, .0125, .0105)*.012; s.shut = np.maximum(s.shut, step(k, .0135, .009)*.75); lit -= np.exp(-np.maximum(k-.012, 0)/.006)*.10; rim = np.minimum(rim, np.abs(k-.012)+.004)
    # skin of the cast: cloudy, damp-edged, with sand in it
    pin = step(s.clouds(.0055, 2, fade=.9), .46, .85)*step(fine+soft*.6, -.4, .4); mottle = s.clouds(.014, 3, fade=.8)
    s.high += soft*.0011+fine*.0004+mottle*.00012+sand*.00022-pin*.0006*pits; lit += soft*.045+fine*.085+mottle*.05+sand*.10-pin*.12*pits
    for k in range(2):
        f = s.clouds(.30-.12*k, 7, fade=.68); m = step(f, .20, .27); lit -= m*(.055+.03*fine)*(.5+age)+np.exp(-((f-.235)/.03)**2)*.035*(.4+age); s.rough += m*(.05-.14*k)
    # air that stood against the form
    where = np.clip(.10+.9*step(s.clouds(.28, 4), -.05, .8), 0, 1); holes = s.pits(1500*pits, (.0005, .0045), where, 1.7)+s.pits(2200*pits, (.0003, .0009), None, 2.); s.high -= holes*.9; lit -= step(holes, .0001, .0012)*.33; s.shut = np.maximum(s.shut, step(holes, .0002, .0025)*.75)
    if age > 0:
        # corners and seams break away and show the stones inside
        f = s.clouds(.06, 6, fade=.62)+np.exp(-rim/.010)*.95+s.clouds(.6, 3)*.45; gone = step(f, 1.42-.30*age, 1.47-.30*age); deep = np.clip(f-(1.42-.30*age), 0, .5); stones = s.pits(30000, (.0015, .0055), s.blur(gone, .004) > .02, 1.2, .35)
        s.high -= gone*(.0010+deep*.009-stones*.7+fine*.0007); s.lay(gone*.85, '#9A9284', .93); lit += gone*(step(stones, .0004, .002)*.26-.06+fine*.14+sand*.10)-s.blur(gone, .004)*(1-gone)*.12
        crack = s.lines(.55*age, (.35, 1.1), .0011, 1.); s.high -= crack*.0012; lit -= crack*.42+s.blur(crack, .005)*.35; s.shut = np.maximum(s.shut, crack*.6)
        # water: dark below what stands out and out of the seams, white where it brought lime
        wet = s.blur(step(s.clouds(.014, 2, (2, 1)), .5, .9)*step(s.clouds(.25, 3), -.1, .5)*np.exp(-rim/.006), .001, .22); wet = s.bend(wet, s.clouds(.10, 3)*.004, 0); wet /= max(float(wet.max()), 1e-6); s.lay(wet*.55*age, '#4B4840', .70)
        lime = s.blur(step(s.clouds(.02, 2, (2, 1)), .7, 1.)*step(s.clouds(.25, 3), .1, .6)*np.exp(-rim/.006)+crack*.05, .001, .12); lime /= max(float(lime.max()), 1e-6); s.lay(lime*.6*age, '#C9C6BC', .9)
        dirt = step(s.hollows(.012), .0002, .0016); s.lay(dirt*.35*age, '#4A453B')
    warm = s.clouds(.45, 5); s.rgb *= 1+warm[..., None]*np.array([.022, .004, -.03], 'f'); s.tint(np.clip(lit, -.75, .5)); s.rough += fine*.05
    s.calm(.32, .75)._shift(.31, .043); return s


def stone(metres=2.4, color='#8D877A', wide=.60, tall=.30, joint=.008, mortar='#6F695E', tooled=.5, age=.5, moss=0., seed=0):
    """cut stone laid in rows: a wall, or paving with `wide` and `tall` alike. joint: metres between two stones. tooled: 0 sawn smooth, 1 rough from the chisel. age: 0 sharp and clean, 1 round, broken and dirty. moss: 0 to 1, green in the joints"""
    s = Sheet(metres, color, .84, seed=seed); d, own = s.blocks(wide, tall, .5, .16); tear = s.clouds(.10, 5, fade=.6); fine = s.clouds(.03, 5, fade=.75); sand = s.sand()*.7+s.clouds(.007, 2, fade=.9)*.5
    d = d+tear*.0045*(.35+age)-joint/2; big = s.clouds(.22, 5, fade=.6); a, b, c, e = (own[..., k] for k in range(4)); face = step(d, -.0005, .0015)
    # each stone has layers of its own, and was cut from another place
    u = s.X*np.cos(e*.5-.25)+(c*9).astype('f'); lay = s.bend(s.clouds(.035, 5, (9, 1), .7), c*1.7, a*2.3+(u-u)); layers = lay*.6+s.clouds(.012, 3, (12, 1), .8)*.4
    chisel = s.bend(s.clouds(.013, 2, (1, 5)), (s.Y*(a-.5)*.9), 0); rough = (.35+.65*step(big+(b-.5)*.8, -.3, .5))*tooled
    flake = s.clouds(.075, 5, fade=.52); ledge = np.floor((flake+tear*.35+fine*.22)*4+a*3)/4; ledge = s.blur(ledge, .0012); broken = step(s.clouds(.28, 4)+(e-.5)*.7, .05, .45)*(.25+.75*tooled)
    r = .004+.012*age; round_ = np.clip(1-np.clip(d, 0, r)/r, 0, 1)**2*r*.55
    s.high += face*((a-.5)*.004+(b-.5)*(s.blur(e, .08)-.5)*.004-round_+big*.0010+layers*.00045+chisel*.0011*rough+ledge*.0030*broken+fine*.0007+sand*.00024)
    pits = s.pits(2600, (.0006, .005), np.clip(.15+big, 0, 1), 1.8, .4, 1.5); s.high -= pits*face*.8
    lit = (a-.5)*.20+layers*.075+big*.05+fine*.085+sand*.085+chisel*.05*rough-step(pits, .0003, .002)*.28
    s.rgb *= 1+((b-.5)*.06+tear*.02)[..., None]*np.array([.9, .1, -1.1], 'f')
    chips = step(flake+np.exp(-np.maximum(d, 0)/.012)*.8, 1.25-.35*age, 1.30-.35*age)*face; s.high -= chips*(.003+.002*fine); lit += chips*(.07+.08*fine)+face*np.exp(-np.maximum(d-.003, 0)/.005)*.07
    # the joint lies back, sandy, and dirt gathers there
    grit = s.clouds(.006, 3, fade=.9); low = 1-face; s.lay(low, mortar, .93); s.high += low*(-.0065+.0012*tear+grit*.0007); lit = lit*face+low*(grit*.13+tear*.08-.12); s.shut = np.maximum(s.shut, low*.35)
    crack = s.lines(.6*age, (.12, .5), .0014, 1.)*face; s.high -= crack*.0016; lit -= crack*.42; s.shut = np.maximum(s.shut, crack*.6)
    s.tint(np.clip(lit, -.75, .5)); near = np.exp(-np.maximum(d, 0)/(.010+.02*age)); s.lay(near*step(tear+fine*.5, -.5, .7)*.45*age, '#3F392F'); s.lay(step(s.hollows(.012), .0004, .0022)*.4*age, '#3A352C')
    wet = s.clouds(.24, 7, fade=.68); s.lay(step(wet, .24, .32)*.20*age, '#4A463C', .74)
    if moss: g = step(near*1.1+s.clouds(.16, 6, fade=.7)*.8, 1.15-.8*moss, 1.40-.8*moss); s.high += g*(.0018+.0012*grit); s.lay(g*(.80+.2*fine), '#4B5426', .96); s.tint(g*(grit*.25+tear*.12))
    s.calm(.8, .5)._shift(.17, .11); return s


def metal(metres=2., color='#8A8D8E', paint=None, plates=(1., .5), rivets=.10, brushed=.5, worn=.4, rust=.3, seed=0):
    """sheet steel. paint: a colour, or None for bare. plates: (wide, tall), or None for one without an end. rivets: metres from one to the next, 0 none. brushed: how plainly one sees the way it was ground. worn, rust: 0 to 1"""
    s = Sheet(metres, color, .40, 1., seed); big = s.clouds(.40, 4); mid = s.clouds(.12, 5, fade=.62); fine = s.clouds(.02, 5, fade=.75); speck = s.sand(); near, heads, top = np.zeros((s.n, s.n), 'f'), np.zeros((s.n, s.n), 'f'), 0*mid
    s.high += big*.0011+mid*.00022      # no plate is quite flat: that is what a light on it shows
    if plates:
        d, own = s.blocks(*plates, 0); s.high += (own[..., 0]-.5)*.0016-step(d, .0022, .0006)*.0035; near = np.exp(-d/.012); s.shut = np.maximum(s.shut, step(d, .0028, .0008)*.7); s.tint((own[..., 1]-.5)*.08)
        if rivets:
            W, H = (metres/max(1, round(metres/p)) for p in plates); x, y = s.X % W, s.Y % H; far = np.full((s.n, s.n), 9., 'f')
            for first, along, across, L, B in ((0, y, x, H, W), (1, x, y, W, H)): m = max(1, round(L/rivets)); far = np.minimum(far, np.hypot((along % (L/m))-L/m/2, np.minimum(across, B-across)-.028)+9*(first < 1)*(np.minimum(along, L-along) < .045+L/m*.35))
            k = far/.0085; heads = step(k, 1.04, .94); top = np.sqrt(np.clip(1-k*k*.86, 0, 1)); s.high += heads*(.0008+top*.0034); near = np.maximum(near, np.exp(-np.maximum(far-.0085, 0)/.006)*(1-heads)); s.shut = np.maximum(s.shut, np.exp(-np.maximum(far-.0085, 0)/.0022)*(1-heads)*.6)
    lines = s.clouds(2.2*s.dot, 1, (45, 1))*.7+s.clouds(.0060, 2, (60, 1), .9)*.4+s.clouds(.02, 2, (20, 1))*.2; lit = lines*.16*brushed*(1-heads)+mid*.05+big*.03+speck*.02; s.rough += lines*.14*brushed+mid*.08+fine*.06+speck*.05; s.high += (lines*.00009+speck*.00002)*brushed
    scratch = np.maximum(s.lines(9*worn, (.03, .35), .0009), s.lines(30*worn, (.01, .07), .0007)); scrape = step(near+heads*top*.7+mid*.55+fine*.25, 1.32-.55*worn, 1.42-.55*worn)
    if paint:
        flaked = step(s.clouds(.035, 6, fade=.80)+near*.34, 1.12-.62*worn, 1.14-.62*worn); bare = np.maximum(np.maximum(scrape, flaked), scratch); on = 1-bare; rim = np.clip(s.blur(bare, .0016)*2, 0, 1)*on
        s.high += on*(.00022+s.clouds(.005, 2)*.00006+speck*.00004); s.lay(on, paint, .46, 0.); lit = lit*(1-on)+on*(big*.05+mid*.06+fine*.05+speck*.03)+rim*.16; s.rough += on*(mid*.09+fine*.06); old = np.maximum(flaked, scrape)
    else: s.high -= scratch*.0001; lit += scratch*.22+scrape*.10; s.rough -= scratch*.1; old = np.maximum(near*.8, .25)
    s.tint(np.clip(lit, -.6, .6))
    if rust:
        f = s.clouds(.05, 6, fade=.74)*.70+near*.50+old*.60; grain = s.clouds(.006, 3, fade=.9); r = step(f, 1.20-.85*rust, 1.40-.85*rust); s.lay(r*.95, '#5A2C17', .92, 0.); s.tint(r*(grain*.35+fine*.25)); s.lay(r*step(fine+grain*.5, .15, .8)*.6, '#A35A27'); s.lay(r*step(fine, -.2, -.8)*.7, '#2B1711'); s.high += r*(grain*.0004+fine*.0003+.0003); s.lay(step(f, 1.02-.85*rust, 1.24-.85*rust)*.28*(1-r), '#7A4422', .7)
        pour = s.blur(r*np.maximum(near, .12)*step(s.clouds(.012, 2), .1, .8), .0012, .11); pour = s.bend(pour, s.clouds(.10, 2)*.002, 0); pour /= max(float(pour.max()), 1e-6); s.lay(pour*1.1*min(1, rust*1.8)*(1-r), '#7E4826', .72, .2 if not paint else 0.)
    film = s.blur(step(s.clouds(.02, 3), .1, .9)*(.06+near), .002, .16); s.lay(film*3*(.3+worn)*(1-heads), '#2A2723', .68, .1 if not paint else 0.)      # what water left as it ran down
    s.lay(near*step(mid+fine*.4, -.6, .6)*.45*(1-heads), '#1F1C1A', .75, 0.)
    s.calm(.6, .6)._shift(.23, .19); return s


def sheet(metres=2.4, color='#8C8A84', rough=.8, metal=0., seed=0): return Sheet(metres, color, rough, metal, seed)


# ---------- what the maker asks
def _surface(s):
    if not isinstance(s, Sheet): raise TypeError('surface() has to give back a sheet: return concrete(..), stone(..), metal(..) or your own sheet(..)')
    for k in ('high', 'rgb', 'rough', 'metal', 'shut'):
        a = np.asarray(getattr(s, k), 'f'); want = (s.n, s.n, 3) if k == 'rgb' else (s.n, s.n); setattr(s, k, np.broadcast_to(a, want).copy() if a.ndim == 0 else a)
        if getattr(s, k).shape != want or not np.isfinite(a).all(): raise ValueError(f'the sheet\'s {k} has to be {want} numbers, and it is {a.shape}{"" if np.isfinite(a).all() else " with some that are none"}')
    if not isinstance(s.metres, (int, float)) or not .05 <= s.metres <= 20: raise ValueError(f'a sheet is .05 to 20 metres wide, not {s.metres!r}')
    p = _pictures(s); return dict(metres=float(s.metres), seams=_seams(s), jumps=_jumps(p['color']), pictures={k: v.tobytes() for k, v in p.items()})


def _seams(s):
    """which sides of it don't go on: there it changes far more from the last point to the first than anywhere inside, or it is another one all along"""
    out = []
    for name, axis in (('left and right', 1), ('top and bottom', 0)):
        cuts = sorted(s._cuts[axis])
        if any(_sharp(a, axis, cuts) for a in (s.rgb.mean(-1), s.high/max(float(np.ptp(s.high)), 1e-9), s.rough, s.metal)) or any(_soft(a, axis, cuts) for a in (*np.moveaxis(s.rgb, -1, 0), s.rough)): out.append(name)
    return out


def _sharp(a, axis, cuts):
    d = np.abs(a-np.roll(a, 1, axis)).mean(1-axis); return d[cuts].max() > 1.3*np.delete(d, cuts).max()+.002


def _soft(a, axis, cuts):
    """a small step that goes the same way along the whole edge. A joint is no such: beside it all is as before, and grain goes both ways"""
    a = a if axis == 0 else a.T; n = len(a); d = np.median((a-np.roll(a, 1, 0)).reshape(n, 16, -1).mean(-1), 1); level = a.mean(1); at = lambda f, p, *k: f[(p+np.r_[k]) % n]
    for p in cuts:
        step_ = d[p]-np.median(at(d, p, -2, -1, 1, 2)); stays = np.median(at(level, p, slice(1, 13)))-np.median(at(level, p, slice(-14, -2)))
        if step_*stays > 0 and min(abs(step_), abs(stays)) > .008+2*np.median(np.abs(at(d, p, slice(-8, -1), slice(2, 9)))): return True
    return False


def _jumps(rgb):
    """the one place that the eye finds again in every repeat: how much lighter or darker than all the rest, and where from 0 to 1. None when nothing does"""
    n = len(rgb); k = n//32; a = rgb.reshape(32, k, 32, k, 3).mean((1, 3, 4))/255; a = (a+np.roll(a, 1, 0)+np.roll(a, 1, 1)+np.roll(a, (1, 1), (0, 1)))/4; d = a/np.median(a)-1
    y, x = np.unravel_index(np.abs(d).argmax(), d.shape); much = float(d[y, x]); u, v = np.nonzero(d*np.sign(much) > .6*abs(much)); far = np.hypot(*(np.minimum(np.abs(i-j), 32-np.abs(i-j)) for i, j in ((u, y), (v, x))))
    return dict(much=much, x=float(x/32), y=float(1-y/32)) if abs(much) > .15 and far.max() < 7 else None      # with others like it elsewhere it is no landmark
