# To make it: put it into your game as models/letter.py, then `orc make letter --size 2048`.
# A letter on old laid paper, 148 by 196 mm, written by hand on both sides. It was folded twice and no longer lies flat.
from kit import *
TRIS = 15000
W, H = .148, .196
# Each letter as the pen goes: strokes of points, x and y from 0 to 1, a stroke from the next by a space.
PEN = {
    'A': '0,0;.45,1;.9,0 .18,.36;.76,.38', 'B': '.08,0;.1,1;.6,.95;.68,.74;.5,.55;.14,.52;.66,.5;.78,.24;.55,.02;.08,0', 'C': '.8,.84;.5,1;.15,.75;.06,.4;.25,.05;.55,-.02;.82,.18',
    'D': '.1,0;.1,1;.55,.92;.84,.55;.7,.14;.4,0;.08,0', 'E': '.78,.98;.12,1;.1,.5;.1,0;.8,.02 .1,.53;.62,.55', 'F': '.8,1;.12,.98;.1,.5;.1,-.04 .1,.54;.6,.56', 'G': '.8,.82;.5,1;.14,.76;.06,.36;.3,.02;.68,.06;.8,.42;.5,.42',
    'H': '.1,1;.08,0 .8,1;.8,-.03 .08,.5;.8,.54', 'I': '.3,1;.28,0', 'K': '.1,1;.1,0 .76,1;.12,.46;.8,-.02', 'L': '.1,1;.08,.02;.74,.03', 'M': '.04,0;.14,1;.5,.3;.86,1;.95,0', 'N': '.08,0;.1,1;.76,.03;.8,1.02',
    'O': '.5,1;.14,.8;.05,.42;.3,.02;.68,.1;.86,.5;.74,.88;.46,1.01', 'P': '.1,-.03;.1,1;.6,.96;.74,.74;.55,.5;.12,.46', 'R': '.08,0;.1,1;.6,.96;.72,.74;.52,.53;.12,.5;.4,.5;.8,-.03', 'S': '.76,.86;.45,1;.15,.8;.3,.57;.65,.42;.74,.16;.4,-.02;.06,.14',
    'T': '-.02,.97;.86,1 .42,.98;.4,-.02', 'U': '.1,1;.08,.3;.35,-.01;.7,.15;.8,1', 'V': '.04,1;.42,0;.84,1.03', 'W': '0,1;.24,0;.48,.7;.72,0;1,1.03', 'Y': '.04,1;.42,.5 .84,1;.24,-.14', "'": '.2,1.05;.14,.8', '.': '.2,.06;.25,.0;.2,.03', ',': '.2,.06;.1,-.16', '-': '.1,.45;.6,.47',
}
WIDE = {'I': .52, "'": .26, '.': .34, ',': .34, 'M': 1.12, 'W': 1.16, ' ': .70}

def write(c, text, at, tall, rng, ink='#1B2230', lean=.16):
    """one line of it: no letter like the one before, darker where the pen was dipped and where it stops"""
    x, y, wet, slow = at[0], at[1], 1., rng.uniform(0, 6)
    for n, sign in enumerate(text):
        size, up, tip = tall*rng.normal(1 if n and text[n-1] != ' ' else 1.12, .07), rng.normal(0, tall*.045)+tall*.10*math.sin(n*.42+slow), rng.normal(.06*math.sin(n*.9+slow), .05)
        for stroke in PEN.get(sign, '').split():
            p = np.array([[float(v) for v in q.split(',')] for q in stroke.split(';')])+rng.normal(0, .022, (stroke.count(';')+1, 2))
            p = np.stack([x+(p[:, 0]*.74+p[:, 1]*(lean+tip))*size, y+up+(p[:, 1]+p[:, 0]*tip)*size], -1)
            press = tall*.155*rng.normal(1, .1)*(.85+.2*wet); ends = [press*1.05]+[press*.82]*(len(p)-2)+[press*rng.uniform(.5, 1)]
            c.line(p, [w*2.1 for w in ends], ink, alpha=.10, soft=.0026)                # it ran into the paper a little
            c.line(p, ends, ink, alpha=.8+.2*wet, soft=.0011, lift=-.00003, rough=.62)
        wet = 1. if rng.random() < .045 else max(wet-.02, .25)
        x += (WIDE.get(sign, .86)*.82)*size*rng.normal(1, .05)

def sheet_of(side):
    """the paper of one side: laid lines, stains, a ring from a cup that came through, grey folds"""
    rng = np.random.default_rng(seed_of('paper')); c = canvas(773, 1024, '#CDBB94', rough=.88); flip = (lambda x: x) if side == 'front' else (lambda x: 1-x)
    X, Y = flip(c.X), c.Y
    c.mottle(5, .09, 3); c.mottle(38, .05, 4); c.mottle(170, .045, 5)
    c.stamp(np.abs((Y*92) % 1-.5)*-1+.44, '#B9A57C', soft=.05, alpha=.20)
    for k in range(6): c.stamp(np.abs(X-.07-k*.172)-.0008, '#B39E74', soft=.002, alpha=.22)
    edge = np.minimum(np.minimum(X, 1-X), np.minimum(Y, c.top-Y)); worn = edge-.03-.022*noise(np.stack([X, Y, Y*0], -1), 7, 4, 8)
    c.stamp(worn, '#8A6B3E', soft=.05, alpha=.34)
    ring = np.hypot(X-.77, Y-.30); wob = .006*noise(np.stack([X, Y, Y*0], -1), 14, 3, 9)
    gone = step(noise(np.stack([X, Y, Y*0], -1), 6, 3, 12), -.45, .35)
    c.stamp(np.abs(ring-.155+wob)-.0005-.004*gone, '#6E4A22', soft=.007, alpha=gone*(.5 if side == 'front' else .24)); c.stamp(ring-.152+wob, '#8E6A38', soft=.012, alpha=.13)
    for _ in range(46):
        a, r = (rng.uniform(.04, .96), rng.uniform(.04, c.top-.04)), rng.uniform(.0012, .0052)
        c.ellipse((flip(a[0]), a[1]), (r, r*rng.uniform(.7, 1.2)), '#7B5A30', soft=r*.9, alpha=rng.uniform(.15, .5))
    for y in (c.top/3, c.top*2/3+.006):
        rub = .5+.5*noise(np.stack([X*3, Y*0+y, Y*0], -1), 9, 3, 11); c.stamp(np.abs(Y-y)-.002, '#7B6540', soft=.007, alpha=.42); c.stamp(np.abs(Y-y)-.0012, '#E4D6B2', soft=.002, alpha=rub*.8)
    return c, rng

def build():
    paper = material('paper', '#CDBB94', 'plain', .88, var=0, dirt=0, fine=[('weave', 1500, .00003, .5)])
    front, rng = sheet_of('front')
    for n, (s, x) in enumerate((('MARTHA,', .10), ('THE OLD LOCK STILL HOLDS,', .10), ('AND I HAVE LOST THE KEY.', .10), ("DON'T BREAK IT. WHOEVER", .10), ('MADE IT LEFT A WAY IN,', .11), ('WHERE ONLY A HAND WOULD', .105), ('FIND IT.', .11), ('TURN THIS OVER.', .30), ('E.', .68))):
        write(front, s, (x, 1.165-n*.118-(.03 if n else 0)-(.03 if n > 6 else 0)), .048, rng)
    back, _ = sheet_of('back'); rng = np.random.default_rng(seed_of('back'))
    for n, s in enumerate(('FEEL ALONG ITS BACK.', 'THREE NUMBERS, STRUCK', 'BEFORE IT WAS EVER SHUT.')): write(back, s, (.11, 1.13-n*.118), .048, rng)
    # and a drawing of it
    ink = '#1B2230'; q = lambda pts, w=.0054, a=.92: back.line(np.array(pts)+rng.normal(0, .0025, (len(pts), 2)), [w, w*.8, w*1.1, w*.7], ink, alpha=a, soft=.0012, lift=-.00003)
    body = [(.33, .60), (.30, .45), (.33, .27), (.47, .17), (.62, .26), (.66, .44), (.63, .60), (.48, .615), (.33, .602)]
    q(body, .0070); q([(x+.006, y-.005) for x, y in body[:6]], .003, .5); q([(.37, .61), (.37, .74), (.48, .83), (.59, .74), (.59, .61)], .0070); q([(.415, .61), (.42, .73), (.48, .775), (.545, .73), (.545, .61)], .0045)
    q([(.40, .44), (.48, .455), (.57, .44)], .0035); q([(.40, .37), (.48, .38), (.565, .37)], .0035); q([(.40, .44), (.398, .37)], .0035); q([(.57, .44), (.566, .37)], .0035)
    for k in range(8): q([(.345+k*.012, .34-k*.014), (.375+k*.013, .385-k*.018)], .0024, .6)
    q([(.84, .60), (.77, .50), (.60, .405)], .0045); q([(.655, .45), (.60, .405), (.668, .40)], .0045)

    # the folds, a curl, one corner that stands up, and edges that aren't cut straight
    rows, cols = 84, 44; v, u = np.meshgrid(np.linspace(0, 1, rows), np.linspace(0, 1, cols), indexing='ij')
    fold = lambda at, k: k*np.maximum(0, .16-np.abs(v-at))*H
    lift = fold(1/3, .30)-fold(2/3+.005, .26)+.0045*(u-.5)**2*4+.0012*np.sin(u*5+v*3)+.016*np.maximum(0, (u-.72)/.28+(v-.80)/.20-1)**2
    flat = np.stack([(u-.5)*W, v*H, v*0], -1); rag = .0003*noise(flat*1., 190, 3, 5); x, z = (u-.5)*W, v*H
    x = x+rag*(np.abs(u-.5)*2)**24*np.sign(u-.5); z = z+np.roll(rag, 7, 1)*(np.abs(v-.5)*2)**24*np.sign(v-.5)
    # three small tears
    for at, deep in ((.655, .0050), (.30, .0026), (.345, -.0036)): x = x-deep*np.maximum(0, 1-np.abs(v-at)/.018)*np.clip((np.sign(deep)*(u-.5)*2-.9)/.1, 0, 1)
    for name, c, side in (('front', front, -1), ('back', back, 1)):
        P = np.stack([x, -lift+side*.0003, z], -1); o = grid(name, P if side < 0 else P[:, ::-1], paper); project(o, c, (0, 0, H/2), W*1.025, (0, side, 0))
