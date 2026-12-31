# An oak barrel, 0.86 m high, that has stood in a cellar for a lifetime: 18 staves that swell, four iron hoops with rivets, two heads of boards.
from kit import *
TRIS = 12000

def build():
    oak = material('oak', '#6B4A2C', 'wood', .72, base2='#3E2A18', edge='#A07C50', var=.5, scale=9, fine=[('pits', 260, .0005, .4)])
    pale = material('head oak', '#7A5836', 'wood', .75, base2='#46301C', edge='#A9845A', var=.45, scale=11)
    iron = material('iron', '#3A3735', 'metal', .55, base2='#6A3A20', edge='#8F8A84', var=.55, scale=22, fine=[('pits', 320, .0004, .5)])
    rng = np.random.default_rng(7)
    H, n = .86, 18
    R = lambda z: .272+.052*math.sin(math.pi*z/H)
    for k in range(n):
        a, half = 2*math.pi*k/n, math.pi/n*.99
        rise, out = rng.uniform(-.004, .004), rng.uniform(-.0015, .0025)
        rows = []
        for z in np.linspace(0, H, 11):
            ro, ri = R(z)+out, R(z)-.024
            ring = [(ro, a-half), (ro, a), (ro, a+half), (ri, a+half), (ri, a), (ri, a-half)]
            rows.append([(r*math.cos(t), r*math.sin(t), z+rise) for r, t in ring])
        rows = [[tuple(np.mean(rows[0], 0))]*6]+rows+[[tuple(np.mean(rows[-1], 0))]*6]      # closed at both ends
        stave = grid(f'stave {k}', np.array(rows), oak, closed=True)
        sculpt(stave, 'wood', .0016, .7, .5)
    for z0, name in ((.030, 'low'), (H-.052, 'top')):
        w, r = .107, R(z0)-.020
        for k in range(-2, 3):
            a, b = max(-r+.002, (k-.5)*w+.0012), min(r-.002, (k+.5)*w-.0012)
            up = [(x, math.sqrt(r*r-x*x)) for x in np.linspace(a, b, 9)]
            o = extrude(f'{name} board {k}', [(x, -y) for x, y in up]+up[::-1], .020, pale, loc=(0, 0, z0+rng.uniform(-.001, .001)))
            sculpt(o, 'wood', .0012, .6, .4)
    # what one would see through the joints
    lathe('dark', [(0, .04), (R(.04)-.022, .04), (R(H/2)-.022, H/2), (R(H-.04)-.022, H-.04), (0, H-.04)], oak, 36)
    for i, (z, wide) in enumerate(((.045, .042), (.235, .034), (H-.235, .034), (H-.045, .042))):
        lo, hi = R(z-wide/2)+.0035, R(z+wide/2)+.0035
        hoop = lathe(f'hoop {i}', [(lo, z-wide/2), (lo+.0045, z-wide/2+.001), (hi+.0045, z+wide/2-.001), (hi, z+wide/2), (lo, z-wide/2)], iron, 72)
        sculpt(hoop, 'forged', .0012, .7, .4)
        t = rng.uniform(0, 6.28)
        for s in (-.03, .03):
            r = R(z)+.0078
            lathe(f'rivet {i} {s}', [(0, 0), (.007, 0), (.0055, .003), (0, .0045)], iron, 12, loc=(r*math.cos(t+s), r*math.sin(t+s), z), rot=(0, math.pi/2, t+s))
    lathe('bung', [(0, 0), (.022, 0), (.020, .016), (0, .017)], pale, 20, loc=(R(H/2)-.003, 0, H/2), rot=(0, math.pi/2, 0))
