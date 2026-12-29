# An iron lantern, 0.34 m high, with a candle in it.
from kit import *
TRIS = 7000

def build():
    iron = material('iron', '#3B3937', 'metal', .5, base2='#5A2E18', edge='#A39E97', var=.4, scale=20, fine=[('hammered', 120, .0006), ('pits', 300, .0004, .4)])
    glass = material('glass', '#C9B98A', 'plain', .12, var=0)
    wax = material('wax', '#D8C49A', 'plain', .5, var=.15, scale=30)
    flame = material('flame', '#FFB04A', 'plain', 1, var=0, emit=(1, .52, .16), strength=6)

    foot = lathe('foot', [(0, 0), (.080, 0), (.084, .008), (.074, .016), (.066, .024), (0, .024)], iron)
    roof = lathe('roof', [(0, .222), (.082, .222), (.086, .228), (.060, .248), (.030, .272), (.024, .290), (0, .292)], iron)
    sculpt(foot, 'forged', .002, .8, .4); sculpt(roof, 'forged', .002, .8, .4)
    for i in range(6):
        a = i*math.pi/3
        bar = tube(f'bar {i}', [(.066*math.cos(a), .066*math.sin(a), z) for z in (.018, .12, .228)], .0042, iron)
        sculpt(bar, 'forged', .0014, .6, .3)
    lathe('pane', [(.058, .022), (.060, .022), (.060, .224), (.058, .224), (.058, .022)], glass)
    candle = lathe('candle', [(0, .022), (.022, .022), (.021, .098), (.015, .104), (0, .100)], wax)
    sculpt(candle, 'smooth', .002)
    lathe('flame', [(0, .100), (.006, .110), (.007, .120), (.003, .138), (0, .146)], flame, 16)
    handle = tube('handle', [(.030*math.cos(t), 0, .312+.030*math.sin(t)) for t in np.linspace(0, 2*math.pi, 28)[:-1]], .0035, iron, closed=True)
    sculpt(handle, 'forged', .0014, .6, .3)
