# The stick that one's own lantern hangs from: a peeled ash branch, 0.70 m, not quite straight, with an iron cap and an eye at its end.
from kit import *
TRIS = 4000

def build():
    ash = material('ash', '#6E5539', 'wood', .7, base2='#46331F', edge='#A98C62', var=.45, scale=12)
    iron = material('iron', '#3B3937', 'metal', .5, base2='#5A2E18', edge='#A39E97', var=.4, scale=20, fine=[('hammered', 120, .0006)])
    rng = np.random.default_rng(3)
    high = np.linspace(0, .69, 24)
    bent = [(.0035*math.sin(z*7+.4)-.0035*math.sin(.4), .003*math.sin(z*9), z) for z in high]
    thick = [.0125-.0035*z/.69+rng.uniform(-.0004, .0004) for z in high]
    stick = tube('stick', bent, thick, ash, n=16)
    sculpt(stick, 'wood', .001, .6, .4)
    x, y, _ = bent[-1]
    cap = lathe('cap', [(0, .640), (.0108, .640), (.0112, .645), (.0100, .692), (.0060, .699), (0, .700)], iron, 24, loc=(x, y, 0))
    sculpt(cap, 'forged', .001, .6, .3)
    eye = tube('eye', [(x+.011*math.cos(t), y, .708+.011*math.sin(t)) for t in np.linspace(0, 2*math.pi, 22)[:-1]], .0026, iron, closed=True)
    sculpt(eye, 'forged', .0008, .5, .3)
