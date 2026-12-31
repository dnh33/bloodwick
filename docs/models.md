# Models out of scripts: orc make

A model is one short script, `models/NAME.py`. It builds a thing the way a craftsman would: out of parts that are cut, turned, forged or carved, each with its material, its wear and its dirt. `orc make NAME` runs it, makes the triangles few, bakes everything fine into pictures, writes `assets/NAME.glb` and draws a sheet of it from all sides.

It needs no Python, no Blender and no compiler on this computer: the first time brings what makes models, about 20 MB, once for all games. The script is no part of the game, and the game never needs it. It runs shut in: no files, no network, no other programs, and it is ended after 10 minutes.

`engine/art/sculpt.mjs` still makes models with Node only: [looks.md](looks.md), part 2.

## A whole one

`models/lantern.py`, then `orc make lantern --draft`:

```python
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
```

Metres, **z up, the front looks to -y**, and seen from the front +x is to the right. The file is turned for the engine by itself: there y is up and the front looks to -z. The model stands on its lowest point. `TRIS` is how many triangles the file may have; `--triangles` beats it.

Every part has a telling name of its own. `np` is numpy, `math` is there, and `print()` shows in the answer. The same script always gives the same model, so draw chance from `np.random.default_rng(seed_of('a name'))`.

## Say it, and watch it grow: orc bench

`orc bench` opens a page in your browser where you say or type what you want. Claude writes the script, the page builds it at once, Claude looks at pictures of it and makes it better, and you go on talking: point at a part, go back a version, show it a picture. *Put it into the game* writes `assets/NAME.glb` and `models/NAME.py`, the same files as here, so `orc make NAME` can go on from there.

It asks Claude through the Claude Code that is installed and signed in on this computer: everybody uses their own account, within its limits, and `orc` has none. Claude gets the talk, the script and the pictures, and no tools. Without it the page still builds what you write under *Code*. An agent doesn't need the page: it writes the script itself, as below.

## Parts

| | |
|---|---|
| `box(name, size, loc, mat, bevel=.004, rot=(0, 0, 0))` | With round edges |
| `lathe(name, [(radius, z), ..], mat, n=48, loc=, rot=)` | Turned: the outline from bottom to top. It begins and ends at radius 0, or comes back to its first point for a ring or a shell |
| `tube(name, points, r, mat, n=10, closed=False)` | A round bar along points. `r` one number, or one for each point |
| `extrude(name, outline, thick, mat, loc=, rot=, holes=[..])` | A flat shape `[(x, y), ..]`, thick along its z: plates, blades, hinges |
| `grid(name, P, mat, closed=False)` | A surface through `P[rows][cols]`: cloth, paper, leaves. From outside, columns run to the right and rows run up |
| `mesh(name, points, faces, mat)` | Your own. Corners run counter-clockwise, seen from outside |
| `from_sdf(name, fn, lo, hi, res, mat)` | Carved out of a formula, see below |
| `cut(o, tool, ..)`, `fuse(o, ..)`, `keep_common(o, ..)` | Closed solids cut and joined. Before `sculpt`; the tools are used up |
| `place(o, loc, rot, scale)`, `aim(o, axis, loc)`, `turn(o, angle, about, axis)` | Sets it down; points its own z along an axis; turns it about a line, as a door on its hinge |
| `copy(o, name, loc, rot, scale)`, `mirror(o, name, axis='x')` | One more; one more on the other side |

Angles are radians. Parts touch what holds them: the answer names those that touch nothing.

## What makes it real

**`sculpt(o, style, res, wear=1, depth=1, wide=0)`** gives a closed solid a real surface: chipped edges, dents, saw marks. `style` is `'wood'`, `'forged'`, `'cast'`, `'stone'`, `'cloth'`, `'smooth'` or your own `fn(points, normals)` that gives metres. `res` is how fine, a large part's size by 150, a tiny one's by 30: mostly .0008 to .005. For a thing one holds, `depth` .2 to .5. `wide` is how far round an edge its wear is felt, for soft carved shapes: about three times `res`.

**`material(name, base, kind, rough, ..)`** is one material in layers:

| | |
|---|---|
| `kind` | `'plain'`, `'wood'`, `'metal'`, `'paint'` (worn to `base2` and then to bare metal), `'stone'`, `'leather'` |
| `base`, `base2`, `edge` | `'#7A5230'` as one sees it: the colour, a second one in patches (dark grain, rust), and that of rubbed edges |
| `rough`, `metal` | 0 to 1 |
| `dirt`, `dust`, `var` | 0 to 1: dirt in corners, dust on what looks up, how much it varies |
| `scale`, `bump` | Patches a metre, 8 for furniture and 20 for a thing in the hand; how strong its small relief is |
| `mask={'moss': '#4A5226'}` | Up to three more colours, where you say: `paint(o, 'moss', values)` after `sculpt`, with 0 to 1 for each of `points(o)` |
| `emit=(r, g, b)`, `strength`, `emit_mask` | It glows, all of it or only where that mask is. A file knows no more than full brightness, so more than 1 looks like 1 in a game: give it a `p.flame` or `p.lamp` that lights what is around |
| `fine=[(what, how many a metre, how deep in metres, how much of it), ..]` | Up to four details that are finer than triangles, worked out for every point of the picture. They cost no triangles |

The details are `'grain'`, `'cracks'`, `'pits'`, `'broken'` (flat broken faces), `'weave'`, `'chisel'` and `'hammered'`; the last number, 0 to 1, may be left out. Old stone: `[('cracks', 4.5, .004, .4), ('pits', 55, .0022, .45), ('chisel', 70, .0009, .5), ('grain', 160, .0009)]`. What is finer than two points of the picture isn't there: a metre of stone in a picture of 1024 shows about 3 mm.

A name that begins with `glass` is seen through, one that begins with `leaf` is a thin blade with two sides. In the engine, light goes into a material whose name begins with `skin` or `wax`, and runs along one that begins with `hair`.

## Painted pictures

An icon, a sign, a page, a worn label: paint it on a canvas, and hang it up or lay it on a part. Such a picture costs no triangles.

```python
def saint():
    c = canvas(512, 640, '#A97F35', metal=.3, rough=.42)           # gilded ground
    c.mottle(9, .22)
    c.ellipse((.5, .82), .33, '#C79A3E', lift=.0006, metal=.45)    # the halo, raised by .6 mm
    c.poly([(.1, 0), (.25, .45), (.75, .45), (.9, 0)], '#4A1713', smooth=True, metal=0, rough=.7)
    c.ellipse((.5, .74), (.15, .20), '#B98A62', metal=0, soft=.004)
    c.line([(.42, .76), (.46, .77), (.49, .76)], [.003, .010, .002], '#2A160C')
    c.line([(.51, .76), (.54, .77), (.58, .76)], [.002, .010, .003], '#2A160C')
    c.crackle(.045, alpha=.55)
    return c

def build():
    gilt = material('gilding', '#B48A38', 'metal', .34, scale=20)
    picture('icon', saint(), .30, (0, 0, .25), gilt)
```

On a canvas x runs from 0 to 1 to the right and y from 0 at the bottom to `c.top`, its height by its width. Every size is a share of the width. Up to 1024 points along a side.

| | |
|---|---|
| `canvas(w, h, color, metal, rough)` | The ground |
| `c.ellipse(at, radii, color, turn=0)`, `c.rect(lo, hi, color)`, `c.poly(points, color, smooth=False)` | Filled shapes |
| `c.line(points, width, color, smooth=True)` | A stroke of the brush; `width` one number, or one for each point |
| `c.stamp(d, color)` | Your own shape: how far each point `c.X`, `c.Y` is from it, below 0 inside |
| `soft`, `alpha`, `lift`, `metal`, `rough` | Every shape and stroke takes them: a soft edge, how strongly it covers, how many metres it stands out or is scratched in, and what it is made of |
| `c.mottle(freq, amount, seed, color)`, `c.crackle(size, color, alpha)`, `c.copy()` | Uneven paint; the net of cracks in old paint; one more to go on with |
| `picture(name, c, width, loc, mat, thick=.012, rot=)` | A flat panel with the picture on its front |
| `project(o, c, center, width, axis=(0, -1, 0), up=, turn=0)` | Shines it on any part from the side of `axis`, like a slide projector. After `sculpt` |

Paint large shapes first, then shade with soft strokes at half `alpha`, then the few sharp ones that one looks at: eyes, mouth, letters. Glass and leaves take no picture.

## Carved out of formulas

`from_sdf` makes the skin of `fn(P)`: how many metres each place `P[.., 3]` is from the thing, below 0 inside. It has to close within `lo` and `hi`. `res` is its size by about 60, and half of the thinnest place at most.

| | |
|---|---|
| `ball(P, c, r)`, `egg(P, c, half)`, `block(P, c, half, r)`, `hoop(P, c, wide, r, axis='z')` | `c` is the middle, `half` half lengths, a block's with its round edges in them |
| `capsule(P, a, b, ra, rb)`, `rod(P, a, b, r)`, `turning(P, side, c)` | From `a` to `b` with round ends, or flat ones; turned from an outline as `lathe` |
| `smin(d, e, k)`, `smax(d, e, k)`, `smax(d, -e, k)` | Both; only where both are; `d` without `e`. Melted together over `k` metres |
| `d-.01`, `shell(d, .02)` | A centimetre fatter and rounder; a hollow skin so thick |
| `ring(P, 12)`, `row(P, (.2, 0, 0))`, `np.abs(P[..., 0])` | 12 round the upright axis, make the one at +x; one every 0.2 m along x; both halves alike |
| `noise(P, freq, octaves, seed)`, `cells(P, freq, seed)`, `flakes(P, freq, seed)` | Clouds from about -1 to 1; 0 at points strewn about; broken faces from about -.5 to .5 |
| `step(x, a, b)` | 0 to 1, softly |

## Surfaces that repeat

A wall, a floor or a ceiling is no model: it is a plain box with a surface on it that goes on without a seam, however large it is. The script then has `surface()` instead of `build()` and gives a sheet back. `models/bunker.py`:

```python surface
# Cast concrete in panels, 2.4 m that repeat.
from kit import *

def surface():
    s = concrete(2.4, '#99968E', panels=(1.2, .6), age=.4, seed=3)
    # soot, higher up in thin patches
    s.lay(step(s.clouds(.10, 6, fade=.7), .25, .7)*.35, '#26221E', rough=.95)
    return s.calm()
```

`orc make bunker` writes `assets/bunker.jpg`, `bunker_relief.jpg` and `bunker_surface.jpg` and says the line for `about`. A thing with that `covering` wears it, in its true size: `kit/README.md`, "Pictures of your own". Its sheet shows a wall of three by three by a lamp from the side and in even light, and two places from half a metre, one of them where four meet. It says so when something doesn't go on over the edge, and when one spot is so light or dark that the eye finds it again in every repeat.

| | |
|---|---|
| `concrete(metres, color, panels=(1.2, .6), ties=True, boards=None, age=.5, pits=1)` | Cast in smooth panels, with the holes where they were held; `boards=.15` for a form of boards so wide, which leave their grain and thin lines |
| `stone(metres, color, wide=.6, tall=.3, joint=.008, mortar=, tooled=.5, age=.5, moss=0)` | Cut stone in rows. `wide` and `tall` alike are paving |
| `metal(metres, color, paint=None, plates=(1, .5), rivets=.1, brushed=.5, worn=.4, rust=.3)` | Sheet steel, bare or painted. `plates=None` for one without an end |

All take `seed=`. **How large:** a sheet has 2048 points each way on the high level, half as many on medium and a quarter on low. From half a metre one sees 1 mm: 2 to 2.4 m is right for a large wall, 1.2 m for what one stands right before. The smaller it is, the sooner one sees it repeat.

Your own, or more on top of one of these: `s = sheet(metres, color, rough=.8, metal=0)`. Everything goes out on one side and comes in on the other. Fields are one number for each point, and numpy works with them.

| | |
|---|---|
| `s.clouds(wide, octaves, stretch, fade)` | Patches about so wide, from about -1 to 1. `stretch=(20, 1)` for grain that lies, `fade` .7 for torn ones |
| `s.sand()` | The finest there is, a number for each point. A surface without it looks soft from near |
| `s.pits(many, (small, large), where)` | Hollows, so many a square metre: how deep, in metres |
| `s.lines(many, (short, long), wide, wander)` | Scratches, and cracks with `wander=1`: 0 to 1 |
| `s.blocks(wide, tall, shift, uneven)` | Laid in rows: metres to the nearest edge, and four numbers from 0 to 1 that are each block's own |
| `s.blur(f, metres, down=)`, `s.bend(f, dx, dy)` | Softer, and drawn down as water does; pushed about |
| `s.high += ..`, `s.rough += ..` | Metres that it stands out, and how rough it is |
| `s.lay(much, color, rough, metal)`, `s.tint(f)` | Another stuff where `much` says so; lighter and darker, .1 is a tenth |
| `s.hollows(wide)` | How much lower a point lies than what is around it: where dirt stays |
| `s.calm(wide, much)`, `s.move(right, up)` | Takes broad light and dark patches back, last of all; shows another part first |

What makes it real is the same as with models: large, middle and finest detail, each of them, and a cause for each stain: water runs down out of joints, edges break first, dirt stays in hollows. What is worked out from `s.X` and `s.Y` by hand has to come round again after `s.metres`.

## With joints

A model with joints becomes a figure that the kit poses: one skin over a skeleton, all in one file. The first joint hangs on nothing, every other one says `up=`. The skin goes with the joints it is nearest to, softly where two meet; `hold(o, 'head')` keeps a whole part stiff with one, such as a helmet.

`models/warden.py`:

```python figure
# A warden of rough clay, 1.7 m, that breathes and lifts its left arm.
from kit import *
TRIS = 9000

def build():
    clay = material('clay', '#7D6650', 'stone', .85, base2='#4C3B2D', edge='#A8927A', var=.4, scale=6, fine=[('cracks', 7, .003, .4), ('grain', 150, .0008)])

    def body(P):
        side = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
        d = smin(egg(P, (0, 0, 1.18), (.24, .15, .30)), egg(P, (0, 0, .86), (.18, .14, .16)), .08)
        d = smin(d, capsule(side, (.10, 0, .82), (.13, 0, .06), .085, .065), .05)
        d = smin(d, capsule(side, (.22, 0, 1.36), (.62, 0, 1.36), .075, .055), .06)
        d = smin(d, ball(P, (0, -.01, 1.58), .115), .05)
        return smax(d, -ball(side, (.045, -.115, 1.60), .028), .01)
    o = from_sdf('body', body, (-.75, -.25, -.06), (.75, .25, 1.75), .014, clay)
    sculpt(o, 'stone', .007, .6, .6, wide=.02)

    joint('hips', (0, 0, .90), (0, 0, 1.00), .17)
    joint('chest', (0, 0, 1.05), (0, 0, 1.40), .20, up='hips')
    joint('head', (0, 0, 1.46), (0, 0, 1.66), .11, up='chest')
    for s, x in (('L', 1), ('R', -1)):
        joint(f'arm.{s}', (.20*x, 0, 1.36), (.42*x, 0, 1.36), .07, up='chest')
        joint(f'hand.{s}', (.42*x, 0, 1.36), (.66*x, 0, 1.36), .06, up=f'arm.{s}')
        joint(f'leg.{s}', (.10*x, 0, .82), (.12*x, 0, .44), .08, up='hips')
        joint(f'foot.{s}', (.12*x, 0, .44), (.13*x, 0, .06), .07, up=f'leg.{s}')

    wave = lambda t: math.sin(2*math.pi*t)
    clip('Idle', 3, {'chest': lambda t: (1.5*wave(t), 0, 0), 'head': lambda t: (0, 4*wave(t), 0)}, {'hips': lambda t: (0, 0, .004*wave(t))})
    clip('Wave', 1.2, {'arm.L': lambda t: (0, 0, 40+15*wave(t))})
```

`joint(name, a, b, r, up=)`: it turns about `a`, reaches to `b`, and `r` is about how thick the body is there. `clip(name, seconds, turns, moves)`: for each joint a function of `t`, from 0 at the begin to 1 at the end. `turns` gives degrees from how it was built: leaning ahead, turning to its left, tipping to its right. `moves` gives metres, mostly only for the hips. A clip that goes round has to end as it began.

**A figure looks to +z in the engine,** as files of figures do, and its left is at +x there and here. Build it with its arms a little away from the body. In the game it is an actor: `kit/README.md`, "Figures". Stone, clay, armour and masks go well this way. For a person, and for whatever walks on two legs, begin with the next part instead.

## People and creatures

A person is a line: `human()` makes a grown body with skin, face, eyes, brows and lashes, a skeleton of 71 joints that knows how far each of them goes, and six clips. `models/keeper.py`:

```python person
# A man of 1.8 m in a work shirt and trousers.
from kit import *
TRIS = 44000
def build():
    human(tall=1.80, face=3, beard=.5)
    cloth = material('cloth shirt', '#5F665E', 'plain', .9, var=.25, scale=9, dirt=.5, edge='#8A9186', fine=[('weave', 900, .0004)])
    denim = material('cloth trousers', '#2F3542', 'plain', .92, var=.3, scale=7, dirt=.4, edge='#5A6273', fine=[('weave', 700, .0005)])
    wear('trousers', ['hips', 'hip', 'knee'], denim, gap=.007, loose=24, hang=1, folds=.022, wide=lambda P: .02*step(P[:, 2], .95, .35)+.004)
    trunk = lambda P: np.minimum(np.minimum(P[:, 2]-.93, 1.527+.45*np.sqrt(P[:, 0]**2+.03**2)+.5*P[:, 1]-P[:, 2]), .47-np.abs(P[:, 0]))
    wear('shirt', trunk, cloth, gap=.007, loose=110, hang=1, folds=.03)
    hair('hair', [material('hair', '#211812', 'plain', 1.), material('hair light', '#33261C', 'plain', 1.)], long=.05)
    act('Nod', 1.5, lambda t: between('Stand', {'nod': 22}, .5-.5*np.cos(2*np.pi*t)), ground=True)
```

| | |
|---|---|
| `human(tall=1.78, woman=0, build=0, face=0, beard=0, brows=1, mat=, eyes=)` | `woman` 0 to 1, `build` -1 lean to 1 heavy, `face` any whole number: each is another face. `mat` is `skin('skin', '#C4967C', hair=, lips=, blush=)`, `eyes` a colour |
| `human(arms=1.3, legs=1, head=.9, hands=1, feet=1, long=, thick=, size=)` | What is no ordinary person: `long={'neck': 1.3}`, `thick={'elbow': .8}`, `size={'hand': 1.2}`, each for the names of joints, as many times as it was. Long arms, a thin neck and pale eyes are already something wrong |
| `skeleton(tall=, places={'hand.L': (.8, -.2, .9)}, thick=)` | The same joints for a body of your own out of `from_sdf`. `places` moves a joint, and what hangs on it moves along; `None` takes it away. Gives back where each is, to build the body round them: `J['elbow.L']` |
| `wear(name, over, mat, gap=.006, loose=0, hang=0, folds=0, wide=)` | Cloth over the body, with a turned hem. `over`: names of joints, or `f(P)` that is above 0 where it lies. `loose` pulls it smooth over hollows, 25 to 60. `hang` 1 lets a shirt fall straight from chest and back, and trousers from the seat, instead of clinging like rubber. `folds` .015 to .035, `wide` is more room in metres. What is worn later lies over what is there |
| `skirt(name, mat, top=, bottom=.45, wide=.1, folds=.02)` | What hangs round both legs: a skirt, a gown, the lower part of a coat. It doesn't swing by itself. For someone who kneels give it `wide` .1 or more, a narrow one tears between the legs. `orc bend` lifts one leg as high as it goes, and there no skirt stays whole: look at that bend, and don't let a clip go so far |
| `hair(name, mat, long=.06, comb='back', wild=.35)` | Strands. `comb` is back, ahead, down, up, or tied into a knot at the back; long loose hair looks thin. The name of its material begins with `hair`. `many` is how many, 20,000 triangles together without it |
| `spot('head')` | Where a joint is, to put a hat there: `hold(o, 'head')` |

**Poses** are degrees for each joint, `(bends, turns about its own length, tips to the side)`, and one number is only the first. All 0 is standing straight with hanging arms. A name without `.L` or `.R` means both sides, and the same number does the same on both. `act(name, seconds, f, ground=False)` makes a clip out of them, with `f(t)` for `t` from 0 to 1.

| Joints | |
|---|---|
| Trunk and head | `hips`, `spine`, `spine.1`, `spine.2`, `chest`, `neck`, `neck.1`, `head`, `jaw`, `eye`, `lid` (58 is shut) |
| Arm and hand | `collar`, `shoulder`, `elbow` (its turn turns the hand), `hand`; `thumb`, `index`, `middle`, `ring`, `pinky`, each with `.mid` and `.tip` |
| Leg | `hip`, `knee`, `foot`, `toes` |
| Several at once | `back` and `nod` share out a bend over the spine and the neck, `grip` from 0, an open hand, to 1, a fist |
| By place | `reach.L`, `reach.R`: `((x, y, z), way)` puts the hand there, `plant.L`, `plant.R` the foot, and arm or leg follow. `move`: `(x, y, z)` for the whole body |

In `Sit` and `Kneel` the hands are laid on the lap for you, on whatever is worn there: palm flat on the thigh, each finger bent until it touches. `blend('Stand', {'grip': 1})` lays one pose over another, `between(a, b, k)` is one on the way. There are `Stand`, `Sit`, `Kneel`, `Reach` and `Look`. A pose that no person can take is refused with the joint and its limit; `limits={'elbow': ((0, 142), (-80, 80), (0, 0))}` at `human()` changes that. `Walk` goes 1.28 m/s at a man's size, `pace=` another speed: move the actor just as fast and its feet stay where they stand.

**`orc bend NAME`** turns every joint as far as it goes and says where skin tears, a part comes off or something is stretched to a thread. Do it after each change of a body or its clothes, and look at its sheet.

What it can't do yet: teeth and a tongue in an open mouth, children, cloth that swings by itself, and faces that show a feeling; it blinks, looks and opens its mouth. The form is by others, see `THIRD-PARTY-NOTICES.md` of the engine: name it in `CREDITS.md` as "Body: Human Base Meshes, Blender Studio, sculpted by Dan Ulrich, CC0; joints and face shapes: MHR, Meta, Apache-2.0; both changed".

## What is too lazy to pass

`orc make` and `orc model` fail a model, with exit code 1, when a large part of it

- has no surface picture, or one that shows a single flat colour and no relief;
- has no relief: light glides over it as over plastic;
- is made of edges as sharp as knives, with no picture that rounds or chips them;
- never went through `sculpt` or `from_sdf` (`orc make` notes in the file how much of it did).

Glass, leaves, hair, eyes, paper, what glows by itself and what is called water, ice or oil are not asked for what they can't have. The name of the material says it, by a whole word: `glass_old`, `hair`, `eyeball`, `page`, `dark_water`. With `--draft` all of it is only said, and the file remembers that it is a draft, so `orc model` fails it until it is made whole.

Some things are truly plain. Then the script says why, in its own words, at least six of them:

```python
PLAIN = 'New enamel, smooth as glass: only the rim is chipped, and that is sculpted'
```

That goes into the file, and `orc model` shows it to everybody who looks. For a file without a script: `orc model FILE.glb --plain "why"`. It is for the rare thing that has to be plain. It is no way round the work.

## Beside the real thing: orc judge

PASS from `orc model` says that a model isn't lazy. Whether it is good, somebody has to see, and not the one who made it.

1. **Before the script, a photo** of a real one, as `models/NAME.photo.jpg`. Look at it and write down what one knows the thing by. It is only looked at here and never goes online with the game.
2. **The best model there is** of something like it, as `models/NAME.best.glb`, if there is one: a scan, or one of yours that has passed. With a folder of good models, set `ORC_BANK` to it, and the one whose name fits best is taken.
3. `orc make NAME`, until it passes and you find nothing more yourself.
4. `orc judge NAME --ask`. It draws one sheet, `.orc/see/judge-NAME.png`: the photo, the best one and yours, in the light of your own game, from 0.5, 1.5 and 4 m. A second Claude, which knows nothing but the sheet, names the three weakest things and says of each whether a player would see it. Without `--ask` give the sheet and the question beside it to a fresh agent, and its answer to `--answer FILE.json`. Never answer for what you made yourself.
5. Mend what it named, make it again, judge it again. It has passed when nothing is left open. The same file isn't judged twice.

`orc judge NAME win --at 9s` takes the light from that moment of `plays/win.play`, and `--stand 2,0,-7` puts the model where it will stand in the game. A figure stands at rest, `--tall 1.8` metres high; the nearest picture looks at its face, or where `--near 0,1.1,0` says, such as its hands. The first time builds the game once more, so it takes a minute or two.

What was said is kept in `models/NAME.judged.json` and holds for that very file. `orc publish` wants it of every model in `assets/`: a new game isn't published without. A game from before that is, and the models that lack it are listed, the worst first.

## When somebody asks you for a model

"Make me a brass lantern" is enough to begin with. Take the likeliest reading and the most striking believable design, not the first ordinary one, build it, and say in a sentence what you chose. What they see first should be finished work and no rough draft: for a thing that one looks at closely 60 to 150 parts, out of loops and small helper functions, in 100 to 220 lines.

Settle before you write: its real size; how a craftsman would build it; the small parts that hold the large ones (nails, straps, rims, hinges, seams, feet); how old it is, and where hands, weather and fire have worn it; and **one place with the finest work**.

- Every solid part goes through `sculpt`. Sizes, places and angles vary a little, out of `np.random.default_rng(seed_of(name))`.
- It could be built: parts overlap, wrap and are fastened, straps have thickness, lids have rims, boards have gaps. Nothing floats, and nothing pokes through.
- One colour leads and one stands against it, never mid-brown on mid-brown. Two or three tints of one wood or metal are better than one.
- Detail has three sizes: outline, parts, surface.

**Judge the sheet as a strict art director,** and in this order. A step counts only when those before it are met; mend the two to five worst faults of the lowest one that isn't, then make it again. Two or three rounds are usual.

1. **Shape:** right proportions, all main parts there, nothing doubled, floating or poking through.
2. **Light and colour:** contrast, and dark parts that one can still read.
3. **Materials:** each is known at a glance. Nothing looks like plastic, a plain solid or noise.
4. **Fine detail:** fastenings, wear and seams, and the finest place holds from near.

**A living thing:** its body out of one `from_sdf`: capsules for limbs, neck and trunk, joined with `smin` over .02 to .06, a little `noise` for bone and muscle, `res` .012 to .016 at a man's size. Head, hands and feet each out of their own at `res` .003 to .006, sunk a little into the body; the head has brow, eye sockets, cheekbones, nose and jaw. Then what makes it itself: horns and claws as tubes that thin out, feathers, hair or rags as many thin strands in a loop. A pose with weight, unless it gets joints.

**A painted face,** H high from chin to hairline and .68 H wide: eyes at half its height, each .2 H wide with one eye's width between them; the nose ends at .3 H, the mouth is at .18 H, the brows .1 H above the eyes. Light falls from one side: the other side, the eye sockets, and what is under nose, lip and chin lie in soft shadow, darker and warmer than the skin (`alpha` .3 to .6, `soft` .02 to .05). Then lights on brow, nose, cheekbone and chin. An eye is a shadow, a greyish white, iris, pupil, a dark upper lid and one small light. It takes 60 strokes or more; strokes thin out at their ends.

What often stops a script: lists of points whose shapes don't fit together; the smallest or largest of a choice, such as `P[P[:, 2] > .3]`, that turned out empty; a tool in `cut` that misses, or swallows all of it.

## How to work

1. **The outline first,** with `--draft`. Look at the black outlines at the foot of the sheet: does one know the thing from them alone?
2. **Then the parts:** rims, straps with thickness, rivets, hinges, seams. Nothing is quite regular; let sizes and angles vary a little.
3. **Then the skin:** two or three tints of one material, dirt, worn edges, `fine`, and one place with the finest work, where the eye goes first.
4. **Whole:** `orc make NAME`, and look at it in the game, beside the others and in the game's light.
5. A line in `CREDITS.md` for the new file, and `.model("NAME.glb")` in `about`.

How many triangles: 1,000 for a small thing, 3,000 to 7,000 for a lamp or a chair, 9,000 for a pillar one stands before, 12,000 to 25,000 for a figure, 30,000 to 45,000 for a `human()` with clothes and hair, and half of that for one of many. A picture of 1024 makes a file of 0.4 to 1.2 MB. Without a graphics card a model takes half a minute to two minutes, and `--draft` a fraction of that.

What it may say:
- *no photo of a real one lies beside it*: [Beside the real thing](#beside-the-real-thing-orc-judge).
- *nobody sculpted .., one flat colour, no relief*: [What is too lazy to pass](#what-is-too-lazy-to-pass).
- *.. triangles, and .. were asked for*: every part keeps a few, and glass and leaves are never thinned.
- *touching nothing*: the part floats. Move it to what holds it, or leave it if it is meant.
- *not closed*: one can look into it. Fine for cloth and leaves; for a solid, begin and end the `lathe` at radius 0.
- *it is not a closed solid*: `cut`, `fuse` and `sculpt` need one.
- *orc make didn't make it*: `assets/NAME.glb` is from elsewhere, and `orc make` writes only over its own. Give the script another name.
