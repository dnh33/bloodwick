# To make it: put it into your game as models/padlock.py, then `orc make padlock --size 2048`.
# An old riveted padlock of blackened iron, 62 mm wide, with a brass cover that hangs over its keyhole and three numbers struck into its back.
from kit import *
TRIS = 15000
MID = .037                                                                                  # the middle of its case, above its lowest point
SIDE = [(0, 0), (.011, .0015), (.021, .008), (.028, .019), (.031, .033), (.0305, .050), (.029, .064), (.0265, .0705), (.021, .0735), (0, .074)]
NUMBERS = {'4': '.62,-.02;.6,1.02;.02,.34;.9,.34', '7': '.0,.98;.86,1;.34,-.02', '2': '.04,.78;.22,1;.62,.98;.76,.72;.5,.4;.02,.02;.84,.03'}
NUMBER = [('4', (-.0165, .0314), .0128), ('7', (-.0043, .0304), .0124), ('2', (.0079, .0315), .0130)]      # struck one by one, so they don't stand in line

def outline():
    far = np.cumsum([0]+[math.dist(a, b) for a, b in zip(SIDE, SIDE[1:])]); t = np.linspace(0, far[-1], 46); half = np.stack([np.interp(t, far, [p[k] for p in SIDE]) for k in (0, 1)], -1)
    for _ in range(3): half[1:-1] = (half[:-2]+2*half[1:-1]+half[2:])/4          # no corners
    return np.concatenate([half, half[-2:0:-1]*(-1, 1)])

def far_inside(x, z, line):
    """metres to an outline, below 0 inside it"""
    d, inside = np.full(x.shape, 9., 'f'), np.zeros(x.shape, bool)
    for a, b in zip(line, np.roll(line, -1, 0)):
        e = b-a; t = np.clip(((x-a[0])*e[0]+(z-a[1])*e[1])/(e @ e), 0, 1); d = np.minimum(d, np.hypot(x-a[0]-t*e[0], z-a[1]-t*e[1]))
        if a[1] != b[1]: inside ^= ((a[1] > z) != (b[1] > z)) & (x < e[0]*(z-a[1])/(b[1]-a[1])+a[0])
    return np.where(inside, -d, d)

def stroke(x, z, text, at, tall):
    p = [np.array([float(v) for v in q.split(',')]) for q in NUMBERS[text].split(';')]; d = np.full(x.shape, 9., 'f')
    for a, b in zip(p, p[1:]): a, b = np.array(at)+a*(tall*.62, tall), np.array(at)+b*(tall*.62, tall); e = b-a; t = np.clip(((x-a[0])*e[0]+(z-a[1])*e[1])/(e @ e), 0, 1); d = np.minimum(d, np.hypot(x-a[0]-t*e[0], z-a[1]-t*e[1]))
    return d

def build():
    iron = material('iron', '#34312E', 'metal', .46, base2='#4B2C1B', edge='#B5AEA4', var=.6, scale=34, dirt=.9, dust=.12, mask={'rubbed': '#57524A', 'black': '#0B0908'}, fine=[('hammered', 190, .00005), ('pits', 620, .00009, .35), ('cracks', 60, .00012, .2)])
    steel = material('iron bow', '#46423E', 'metal', .36, base2='#4B2E1D', edge='#CFC8BC', var=.5, scale=30, dirt=.7, fine=[('pits', 700, .00016, .5), ('hammered', 260, .00012)])
    brass = material('brass', '#86693A', 'metal', .4, base2='#4A3D24', edge='#E6C878', var=.5, scale=38, dirt=.95, fine=[('pits', 900, .00005, .25), ('hammered', 260, .00003)])
    rng, line = np.random.default_rng(seed_of('padlock')), outline()
    KEY = (0, .0335)

    def case(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; d = far_inside(x, z, line)
        slab = lambda inner, c, half, r: np.minimum(np.maximum(d+inner+r, np.abs(y-c)-half+r), 0)+np.hypot(np.maximum(d+inner+r, 0), np.maximum(np.abs(y-c)-half+r, 0))-r
        full = smin(slab(.0026, 0, .0095, .0006), np.minimum(slab(0, -.0100, .0016, .0009), slab(0, .0100, .0016, .0009)), .0008)      # the rim lies back between two plates
        full = smax(full, -(np.hypot(d+.0052, np.abs(y)-.0118)-.00062), .0004)                # a line cut all round, on both plates
        hole = np.minimum(np.hypot(x-KEY[0], z-KEY[1]-.0035)-.0033, np.maximum(np.abs(x-KEY[0])-.0016, np.abs(z-KEY[1]+.003)-.0062)); full = smax(full, -np.maximum(hole, y+.004), .0005)
        struck = np.full(x.shape, 9., 'f')
        for s, at, tall in NUMBER: struck = np.minimum(struck, stroke(-x, z, s, at, tall))
        return smax(full, -np.maximum(struck-.00112, .0107-y), .0004)
    o = from_sdf('case', case, (-.034, -.0135, -.003), (.034, .0135, .077), .00062, iron)
    sculpt(o, lambda P, N: .00009*noise(P, 90, 3, 2)+.00002*noise(P, 480, 2, 3), .0008, .7, .5, wide=.0016)

    # fingers have rubbed the plate bright round the numbers, and what collects in them stays black
    P = points(o); d = np.full(len(P), 9., 'f')
    for s, at, tall in NUMBER: d = np.minimum(d, stroke(-P[:, 0], P[:, 2], s, at, tall))
    back = P[:, 1] > .0095; paint(o, 'rubbed', back*step(d+.0035*noise(P, 110, 3, 6), .018, .0)*.5); paint(o, 'black', back*step(d, .00150, .0009))

    for n, (x, z) in enumerate(((.0235, .0635), (-.0235, .0635), (.0245, .029), (-.0245, .029), (.0115, .0078), (-.0115, .0078))):
        for side in (-1, 1):
            r = lathe(f'rivet {n}{side}', [(0, -.001), (.0027, -.001), (.00275, .0002), (.0022, .0011), (.0011, .0016), (0, .0017)], iron, 22); aim(r, (0, side, 0), (x+rng.normal(0, .0003), side*.0113, z+rng.normal(0, .0003)))
            sculpt(r, 'forged', .0004, .6, rng.uniform(.06, .14))
    t = np.linspace(0, math.pi, 22); bow = [(.0172, 0, .066), (.0172, 0, .084)]+[(.0172*math.cos(a), 0, .092+.0172*math.sin(a)) for a in t]+[(-.0172, 0, .084), (-.0172, 0, .066)]
    sculpt(tube('bow', bow, [.0047]*2+[.0047+.0003*math.sin(a) for a in t]+[.0047]*2, steel, 22), 'smooth', .0008, .8, .25)
    for x in (-.0172, .0172): sculpt(lathe(f'collar {x}', [(.0049, .0725), (.0078, .0725), (.0080, .0745), (.0070, .0764), (.0054, .0768), (.0049, .0766), (.0049, .0725)], iron, 32, (x, 0, 0)), 'forged', .0005, .8, .12)

    # brass round the keyhole, and the cover that has swung a little aside
    def ring_of(P):
        x, y, z = P[..., 0]-KEY[0], P[..., 1]+.0121, P[..., 2]-KEY[1]; oval = (np.hypot(x/.0088, z/.0112)-1)*.0095
        hole = np.minimum(np.hypot(x, z-.0035)-.0036, np.maximum(np.abs(x)-.0019, np.abs(z+.003)-.0065)); return smax(smax(oval, np.abs(y)-.0008, .0005), -hole, .0004)
    sculpt(from_sdf('keyhole guard', ring_of, (-.0095, -.0135, .0215), (.0095, -.0107, .0455), .0003, brass), 'smooth', .0005, .6, .1)
    for z in (.0092, -.0092): sculpt(aim(lathe(f'pin {z}', [(0, -.001), (.0009, -.001), (.0009, .0003), (.0005, .0006), (0, .0006)], brass, 14), (0, -1, 0), (KEY[0], -.0127, KEY[1]+z)), 'smooth', .0003, .5, .05)
    PIN = (0, -.0137, .0565)
    leaf = [(0, .0052), (.0036, .0040), (.0050, .0008), (.0044, -.004), (.0052, -.010), (.0078, -.0165), (.0080, -.0225), (.0052, -.0282), (.0016, -.0304)]; leaf = ([(-x, z) for x, z in leaf if x > 0]+leaf[::-1])
    cover = extrude('cover', leaf, .0015, brass, PIN, (math.pi/2, 0, 0)); sculpt(cover, lambda P, N: .00008*noise(P, 240, 3, 7), .0005, 1, .5, wide=.0012); turn(cover, 1.0, PIN, 'y')
    knob = lathe('cover knob', [(0, -.0008), (.0016, -.0008), (.0016, .0008), (.0025, .0018), (.0022, .0030), (0, .0034)], brass, 20); aim(knob, (0, -1, 0), (PIN[0], PIN[1]-.0006, PIN[2]-.0245)); turn(knob, 1.0, PIN, 'y'); sculpt(knob, 'smooth', .0004, .5, .05)
    pin = lathe('cover pin', [(0, -.003), (.0016, -.003), (.0016, .0004), (.0030, .0008), (.0024, .0021), (0, .0025)], iron, 22); aim(pin, (0, -1, 0), (PIN[0], PIN[1]-.0006, PIN[2])); sculpt(pin, 'forged', .0004, .6, .08)
