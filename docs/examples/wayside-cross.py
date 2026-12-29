# To make it: put it into your game as models/wayside-cross.py, then `orc make wayside-cross`.
# An old wayside cross of limestone on a stepped foot, 1.2 m: wheel head, bosses, an iron band with rivets.
from kit import *
TRIS = {'game': 9000}
def rnd(n): return np.random.default_rng(seed_of(n))
def build(level):
    stone = material('limestone', '#857B67', 'stone', .85, base2='#5C5445', edge='#BDB39A', var=.4, scale=6, dirt=.9, mask={'moss': '#4A5226'},
                     fine=[('cracks', 4.5, .0040, .4), ('pits', 55, .0022, .45), ('chisel', 70, .0009, .5), ('grain', 160, .0009)])
    iron = material('iron', '#3B3937', 'metal', .5, base2='#5A2E18', edge='#A39E97', var=.4, scale=16, dust=.1, fine=[('hammered', 110, .0007), ('pits', 260, .0005, .5)])
    def bx(P, c, h, r):
        q = np.abs(P-np.array(c, 'f'))-np.array(h, 'f')+r
        return np.linalg.norm(np.maximum(q, 0), axis=-1)+np.minimum(q.max(-1), 0)-r
    def own(P, N): return .0022*noise(P, 9, 4, 1)+.0010*noise(P, 40, 2, 2)      # weathered, without cracks: those are finer than the mesh
    def body(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        w = .075-.018*(z-.25)
        shaft = bx(np.stack([x*.075/np.maximum(w, .03), y, z], -1), (0, 0, .70), (.075, .055, .50), .012)
        arms = bx(P, (0, 0, .92), (.25, .05, .062), .012)
        R = np.sqrt(x*x+(z-.92)**2)
        ring = np.maximum(np.abs(R-.175)-.026, np.abs(y)-.036)
        d = smin(smin(shaft, arms, .02), ring, .014)
        for a in (.785, 2.356, 3.927, 5.498):
            c = np.linalg.norm(np.stack([x-.098*math.cos(a), y*0, z-.92-.098*math.sin(a)], -1), axis=-1)-.030
            d = np.maximum(d, -c)
        for c, r in (((0, .92), .045), ((.19, .92), .026), ((-.19, .92), .026), ((0, 1.11), .026)):
            for s in (-1, 1): d = smin(d, np.linalg.norm(P-np.array((c[0], s*.045, c[1]), 'f'), axis=-1)-r, .012)
        panel = bx(P, (0, -.062, .52), (.042, .016, .17), .006); d = np.maximum(d, -panel)
        for k in range(4):
            t = np.sqrt(x*x+(z-.40-k*.08)**2); d = smin(d, np.sqrt((t-.030)**2+(y+.049)**2)-.0085, .005)
        d = smin(d, bx(P, (0, 0, .165), (.14, .115, .06), .012), .015)
        return smin(d, bx(P, (0, 0, .055), (.21, .18, .055), .014), .008)
    o = from_sdf('cross', body, (-.29, -.22, -.02), (.29, .22, 1.24), .006, stone)
    sculpt(o, own, .004, .8, wide=.012)
    P = points(o); paint(o, 'moss', step(noise(P, 9, 3, 4), .05, .5)*step(-P[:, 2], -.45, -.05))
    z, h = .33, .016; F = [(-.0755, -.0555), (.0755, -.0555), (.0755, .0555), (-.0755, .0555)]
    outer = [(x*1.09, y*1.13) for x, y in F]; inner = [(x*.96, y*.95) for x, y in F]
    sculpt(extrude('iron band', outer, h*2, iron, (0, 0, z), holes=[inner]), 'forged', .003, 1, .5)
    for i, x in enumerate((-.05, 0, .05)):
        r = lathe(f'rivet {i}', [(0, -.004), (.008, -.004), (.0085, .001), (.006, .005), (0, .0065)], iron, 18); aim(r, (0, -1, 0), (x, -.0625, z)); sculpt(r, 'forged', .0014, .5, .4)
