// What Claude is told and how its answer is read. The page has no system prompt, so everything stands in the message.

import { own } from './own.js';

const KIT = `THE KIT (Python; numpy is np, math is there; "from kit import *" gives all of this). Metres, Z up, the FRONT looks to -Y, seen from the front +X is to the right. The model stands on its lowest point.

material(name, base, kind, rough, base2=, edge=, grime=, dirt=.8, dust=0, var=.3, scale=8, bump=1, mask={'moss': '#3F4A1E'}, emit=(r,g,b), emit_mask='name', strength=0, metal=, Coat_Weight=)
  colours: '#RRGGBB' as one sees it, or linear (r, g, b). kind: 'plain', 'wood' (grain along each part's longest side), 'metal' (patina base2, scratches), 'paint' (worn to primer base2 and bare metal edge), 'stone', 'leather'.
  base2 = second colour (dark grain, rust, patina), edge = colour of worn edges, dirt 0-1 = grime in recesses, dust 0-1 = dust on upward faces, var 0-1 = variation, scale = large noise per metre (8 for furniture, 15-30 for a hand-sized thing), bump = fine relief. At most 3 masks. fine=[(what, how many per metre, depth in metres, how much of it 0-1), ...]: up to four details finer than triangles, for every point of the picture, at no cost: 'grain', 'cracks', 'pits', 'broken' (flat broken faces), 'weave' (cloth), 'chisel', 'hammered' (metal). Old stone: fine=[('cracks', 4.5, .004, .4), ('pits', 55, .0022, .45), ('chisel', 70, .0009, .5), ('grain', 160, .0009)]; forged iron for the hand: [('hammered', 120, .0006), ('pits', 300, .0004, .4)]. Give it to every material that is seen close. A name that begins with "glass" is see-through; one that begins with "leaf" is a two-sided thin blade: make both kind 'plain' with var=0. A name with wax, skin or hair in it gets that shading in the engine.
box(name, size, loc, mat, bevel=.004, rot=(0,0,0))        lathe(name, [(radius, z), ...] bottom to top along the outside, mat, n=48, loc, rot): start and end at radius 0, or come back to the first point for a ring or shell
tube(name, points, r or [r per point], mat, n=10, closed=False)     grid(name, P[rows][cols], mat, closed=False): an open surface; from outside, columns run right and rows run up
extrude(name, outline [(x, y), ...], thick, mat, loc, rot, holes=[outline, ...]): a flat shape, thick along its Z, middle at 0: blades, plates, brackets, hinges
mesh(name, verts, faces, mat, smooth=35): faces counter-clockwise from outside     from_sdf(name, fn(P[...,3]) -> distance, lo, hi, res, mat): organic solids; with capsule(P, a, b, ra, rb), smin(a, b, k), noise(P, freq, octaves, seed) (about -1 to 1). Also ball(P, c, r), egg(P, c, half), block(P, c, half, r), hoop(P, c, wide, r, axis), rod(P, a, b, r) with flat ends, turning(P, [(radius, z), ...]), smax(a, -b, k) cuts b out softly, shell(d, thick) hollow, ring(P, 12) twelve round the upright axis (make the one at +x), row(P, (.2, 0, 0)), cells(P, freq, seed) 0 at strewn points, flakes(P, freq, seed) broken stone. It must close inside lo..hi; res about size/60
sculpt(o, style, res, wear=1, depth=1, wide=0): fine mesh, worn chipped edges, real surface. style 'wood', 'forged', 'cast', 'stone', 'cloth' (leather too), 'smooth' or your own function(points, normals) -> metres. res = part size / 150 for large parts, / 30 for tiny ones (typically .0008 to .005). The relief of a style is made for things of furniture size: for a hand-sized thing use depth .2 to .5. For soft shapes out of from_sdf wide = 3*res lets their edges wear. ONLY closed solids; hollow vessels are fine when the wall is thicker than about .0015.
place(o, loc, rot, scale)   aim(o, axis, loc): its own Z points along axis   turn(o, angle, about=(x,y,z), axis='z'): turns a part, wherever it stands, about a line (door, lid)   copy(o, name, loc, rot, scale)   mirror(o, name, axis='x'): a copy on the other side of the middle; both return the new part
cut(o, tool, ...), fuse(o, ...), keep_common(o, ...): on closed solids, before sculpt. The tools are used up.
points(o), normals(o), set_points(o, P), paint(o, 'mask name', values 0-1 per point): after sculpt, in the part's own coordinates   step(x, a, b)   seed_of(name)
joint(name, a, b, r, up='the joint it hangs on'), hold(o, 'joint') and clip(name, seconds, {joint: lambda t: (lean ahead, turn left, tip right) in degrees}, {joint: lambda t: (x, y, z) in metres}), t from 0 to 1: only when the person asks for a figure that moves; the page shows it at rest, the file has the movements.
A script defines TRIS = {'game': 14000} (triangles of the finished file: small prop 2000-8000, hero prop 10000-20000, large furniture or a creature up to 40000) and def build(level): ... Every part has its own telling name ('left hinge strap'), because the person points at parts by name. No files, no network, no input(). It must run in a few seconds: 40 to 200 parts, no more than about 1.2 million triangles.`;

const BAR = `THE BAR, for the finished model. A bare box, a smooth cylinder, or a handful of parts is not enough. Settle quickly on the real size, how a craftsman would build it, the parts with the small ones (fasteners, straps, rims, hinges, seams, feet, stitching, cords), its age and where hands, weather and fire have worn it, and ONE focal point with the finest work.
- Every solid part goes through sculpt(). Nothing is perfectly regular: sizes, places and angles vary a little from a seeded generator (np.random.default_rng(seed_of(name))).
- Construction is believable: parts overlap, wrap and are fastened; straps have thickness and rivets, lids have rims, boards have gaps, handles have mounts. No part floats: everything touches what holds it, and nothing pokes through where it should not.
- Materials have layers: base with variation, base2, dirt in recesses, worn edges, dust. One dominant colour and one accent, no mid-brown on mid-brown. Two or three tints of the same wood or metal are better than one.
- Three sizes of detail: silhouette, parts, surface. The outline alone must say what it is.
- Living things are not smooth blobs: from_sdf for the body, then a sculpt function that follows growth.${own.times ? `\n- ${own.times}` : ''}`;

const FIRST = `THE FIRST VERSION IS THE ONE THEY JUDGE. They want to say "wow" at once, not to talk a rough draft into shape. So build the finished thing now, to the full bar: 60 to 150 parts through loops and small helper functions, a script of about 120 to 220 lines, every surface sculpted, the focal point finished, wear and dirt where they belong, no placeholder and nothing left "for later". Choose the most striking believable design, not the first ordinary one.`;

const CARE = `Begin with <say> at once, then the script; an answer takes five minutes at most. Mistakes that stopped scripts before: arrays whose shapes do not fit together; the smallest or largest of a selection such as P[P[:, 2] > .3] that turned out empty; a tool that misses what it cuts or swallows all of it.`;

const PAINT = `PAINTING ON A SURFACE (faces on icons, signs, dials, pages, embroidery, inlays, tattoos, maps). Shapes in relief cannot make a painted face: paint it.
c = canvas(w, h, color, metal=0, rough=.6): up to 1024 px; x runs 0..1 left to right, y 0..c.top (= h/w) bottom to top, all sizes are shares of the width. Strokes lie on top of each other in the order you write them:
c.ellipse((x, y), (rx, ry), color, turn=0)   c.poly([(x, y), ...], color, smooth=False)   c.rect((x0, y0), (x1, y1), color)   c.line([(x, y), ...], width or [width per point], color): thin it out at the ends, like a brush   c.mottle(freq, amount, seed, color=None): uneven paint   c.crackle(size, color, alpha): old varnish   c.copy()
every stroke also takes soft= (width of its soft edge, for shading), alpha=, lift= (metres of relief: +.0004 thick paint or gilding, -.001 a gouge), metal=, rough=. c.X, c.Y are the pixel coordinates for a stroke of your own: c.stamp(distance array, color, ...).
picture(name, c, width, loc, mat, thick=.012): a flat panel with the picture on its front.   project(part, c, center, width, axis=(0,-1,0)): lays it on any part, also a curved one, from the side of axis; do it last, after place and sculpt.
Paint as a painter does: ground, big shapes, soft shadows, half-tones, lights, then thin lines; 60 or more strokes for a face; loops for hair, folds, rays, letters. A FACE of height H (chin to hairline), width .68 H: eyes at half the height, .2 H wide, one eye-width apart; nose down to .3 H; mouth at .18 H; brows .1 H over the eyes. Use a three-quarter light: one side of the face, the eye sockets, under the nose, lip and chin in soft shadow (darker and warmer than the skin, alpha .3 to .6, soft .02 to .05), then lights on brow, nose, cheekbone, chin. Eyes: socket shadow, whites (greyish, not white), iris, pupil, dark upper lid line, a small light. Damage: strokes with lift=-.001 or deeper that show bare wood or ground, with a pale raised edge beside them, ragged through many short pieces.`;

const SAINT = `AN EXCERPT OF A PAINTED HEAD at the level that is expected (goes on with hair, robe, halo pattern, lettering, frame):
    c = canvas(640, 832, '#A97F35', metal=.3, rough=.42); c.mottle(9, .22, 1); c.mottle(40, .5, 2, '#5B3A1C')
    cx, cy, H = .5, .80, .40; f = lambda u, v: (cx+u*H, cy+v*H)      # u, v in head heights, (0, 0) the middle of the face
    c.ellipse(f(0, .05), .33, '#C79A3E', lift=.0006, metal=.45, rough=.3); c.ellipse(f(0, .05), .315, '#A97B2B', lift=-.0004, soft=.004)
    for a in np.linspace(0, 2*np.pi, 72, endpoint=False): c.line([f(.62*np.cos(a), .12+.62*np.sin(a)), f(.77*np.cos(a), .12+.77*np.sin(a))], [.002, .006], '#E0BC66', lift=.0004, metal=.45)
    c.poly([f(*p) for p in ((-.33, .1), (-.31, -.18), (-.2, -.42), (0, -.52), (.2, -.42), (.31, -.18), (.33, .1), (.27, .4), (0, .52), (-.27, .4))], '#B98A62', smooth=True, metal=0, rough=.55, soft=.004)
    c.ellipse(f(.22, -.05), (.05, .15), '#5A3320', soft=.05, alpha=.55)      # the side away from the light
    for s in (-1, 1):
        c.ellipse(f(s*.15, .03), (.045, .026), '#5E3823', soft=.02, alpha=.6); c.ellipse(f(s*.15, .0), (.034, .013), '#CDBb9C', soft=.002); c.ellipse(f(s*.15+.01, .003), .0125, '#3A2415'); c.ellipse(f(s*.15+.01, .003), .006, '#0E0906'); c.ellipse(f(s*.15-.005, .018), .0028, '#F4E8D0')
        c.line([f(s*.06, -.005), f(s*.12, .035), f(s*.19, .03), f(s*.25, -.01)], [.003, .008, .007, .002], '#2A160C'); c.line([f(s*.05, .10), f(s*.15, .14), f(s*.27, .09)], [.010, .011, .003], '#3B2314', soft=.003)`;

const LIGHT = `KEEP IT SMALL THIS TIME. Your last tries took so long that no answer came. Begin with <say> right away. Do the one thing that matters most: for a new model about 80 lines and 40 parts with a strong outline and true materials; for a change or a repair one or two edits.`;

const FIGURE = `A FIGURE OR CREATURE, how it goes well here: the body from ONE from_sdf: capsules for thighs, shins, upper arms, forearms, neck and torso joined with smin (k .02 to .06), a little noise() for bone and muscle, res .012 to .016 at a man's size; build one side and use np.abs(P[..., 0]) where the pose is even. Head, hands and feet as from_sdf of their own at res .003 to .006, sunk a little into the body, the head with brow, cheekbones, eye sockets, nose and jaw. Then what makes it itself: horns, claws and teeth as tubes that thin out, feathers, hair or rags as many thin grid or tube strands in a loop. Give it a pose with weight and intent, not a T. sculpt with 'smooth' or a function of your own for skin, res .004 to .008. TRIS up to 40000.`;

/** They ask for something new, so the model on the table has no say in it. */
export const anew = (text) => /\b(brand[- ]?)?new (model|figure|prop|object|one|thing)\b|\b(another|a different|the next) model\b|\bsomething (new|else entirely)\b/i.test(text);
/** They ask for a whole thing, or the same one much better: that takes a full script, not a patch. */
export const whole = (text) => /\b(create|build|design|remake|redo|rework|rebuild|start over|from scratch|much better|better version|way better|more detail(ed)?|higher quality|awesome)\b/i.test(text) || /^\W*(please |can you |could you |i want |make |let'?s make )+(me |us )?(an?|another) \w+/i.test(text) && !/\b(in|on|to|into|for|at) (the|its|it|his|her|this|that)\b/i.test(text);
const PAINTED = /paint(?!er'?s brush)|portrait|icon\b|saint|picture|mural|fresco|canvas|poster|label|sign\b|dial|clock|map\b|page|book|manuscript|tarot|card\b|embroider|tapestry|banner|flag|tattoo|inlay|stained|rune|letter|inscription|engrav|carpet|\brug\b|mask|doll|face/i;

const LADDER = `HOW TO JUDGE THE PICTURES (a gated ladder; a tier only counts when the ones below it are met). 1 Shape: right proportions, all main parts there, nothing missing, floating, doubled or poking through. 2 Light and colour: palette, contrast, dark parts still readable. 3 Materials: every surface reads as the right material at a glance; nothing looks like plastic, a primitive or plain noise. 4 Fine detail: fasteners, wear, seams, the focal point holds up close. Name the failures of the lowest tier that is not met, with places and measures, and fix those first.`;

const FORM = `HOW TO ANSWER. Exactly this, nothing outside the tags:
<say>One or two short spoken sentences to the person, plain words, no code words, no lists. They hear this while you build. Say what you are making or changing and the choice you made, not that you will do it well.</say>
<name>two or three words</name>   (only for a new model)
then EITHER the whole script:
<script>
from kit import *
...
</script>
OR, for a change to the present script, one or more small replacements. FIND must be copied exactly from the present script, whole lines, and occur only once:
<edit>
<<<<<<< FIND
lines as they are
=======
lines as they shall be
>>>>>>> END
</edit>
If they also say that they want to keep the model or save it to the bank, add <keep>bank</keep>; if they want it in the game, <keep>game</keep>. The page does the saving; say so in a word.
Prefer edits when less than about a third changes. For a question or small talk answer with <say> alone. If they ask for something else entirely, write a new script. If something is unclear, choose the likeliest reading, build it and say what you chose; don't ask first. If they name a part they have chosen, change that part.`;

const EXAMPLE = `AN EXCERPT AT THE LEVEL THAT IS EXPECTED (a full model has many more parts):
from kit import *
TRIS = {'game': 16000}
def rnd(n): return np.random.default_rng(seed_of(n))
def build(level):
    oak = material('oak', '#7A5230', 'wood', .62, base2='#2B190D', edge='#A98254', var=.45, dust=.25)
    iron = material('iron', '#3B3937', 'metal', .46, base2='#4A2A18', edge='#A39E97', var=.4, scale=12, dust=.2)
    def plank(n, size, loc, rot=(0, 0, 0)):
        j = rnd(n).uniform(-1, 1, 6); o = box(n, (size[0]+j[0]*.004, size[1]+j[1]*.003, size[2]), (loc[0]+j[2]*.002, loc[1]+j[3]*.0015, loc[2]), oak, .005, (rot[0]+j[4]*.008, rot[1]+j[5]*.004, rot[2]))
        return sculpt(o, 'wood', .005, wear=1.2)
    def rivet(n, p, axis, r=.0135):
        o = lathe(n, [(0, -.006), (r, -.006), (r*1.04, .001), (r*.9, .0055), (r*.55, .0088), (0, .0098)], iron, 18)
        aim(o, axis, p); return sculpt(o, 'forged', .0018, .5, .5)
    z = .02
    for i, h in enumerate((.105, .088, .112, .085)): plank(f'front plank {i}', (.98, .032, h-.003), (0, -.27, z+h/2)); z += h
    for s, x in (('left', -.215), ('right', .215)):
        sculpt(box(f'{s} strap', (.062, .008, z), (x, -.290, z/2+.01), iron, .002), 'forged', .003, 1.1)
        for k in (.07, .17, .27, .36): rivet(f'{s} strap rivet {k}', (x+rnd(f'{s}{k}').uniform(-.002, .002), -.294, k), (0, -1, 0))`;

/** job.first: a new model; job.light: after an answer that never came. job: { ask, script, name, picked, talk: [{who, text}], facts, error, check, hasPicture, hasReference } */
export function prompt(job) {
  const p = ['You build 3D models for a game, live, with a person who talks to you by voice. Your Python script makes the model; the page runs it at once and shows it. What they say comes from speech recognition: read odd words by their sound.', KIT, BAR, LADDER, FORM, ...(job.error ? [] : [EXAMPLE])], full = (job.first || job.whole) && !job.error && !job.check;
  const about = `${job.ask} ${job.name ?? ''}`; if (own.world?.when.test(about)) p.push(own.world.text);
  if (/demon|devil|daemon|creature|monster|figure|person|\bm[ae]n\b|wom[ae]n|priest|nun|witch|angel|statue|animal|beast/i.test(about)) p.push(FIGURE);
  if (PAINTED.test(`${about} ${job.script && /\bcanvas\(/.test(job.script) ? 'painted' : ''}`)) p.push(PAINT, ...(job.error ? [] : [SAINT]));
  if (job.talk?.length) p.push(`WHAT WAS SAID SO FAR\n${job.talk.map((t) => `${t.who === 'you' ? 'Person' : 'You'}: ${t.text}`).join('\n')}`);
  if (job.techniques) p.push(`TECHNIQUES FROM OUR MODEL BANK that worked before; use what fits:\n${job.techniques}`);
  if (job.like) p.push(`THE BANK'S SCRIPT of "${job.like.name}", which they mention; take from it what they mean:\n<banked>\n${job.like.script}\n</banked>`);
  if (job.script) p.push(`THE PRESENT SCRIPT of "${job.name}"\n<present>\n${job.script}\n</present>`); else p.push(job.first ? 'They want a new model; nothing of an earlier one is needed. Answer with <name> and a whole <script>.' : 'There is no model yet.');
  if (job.facts) p.push(`WHAT THE PAGE MEASURED: ${job.facts}`);
  if (job.picked) p.push(`THE PERSON HAS CHOSEN THIS PART and means it with "this" or "that": "${job.picked}"`);
  const pictures = []; if (job.hasPicture) pictures.push('four views of the present model on one sheet (front left, back right, the chosen or finest part close up, from above)'); if (job.hasReference) pictures.push('a picture from the person. Either it shows what they want: follow its shape, proportions, parts and materials. Or it is a screenshot or photo of the present model, to point at a fault: find that very place, name it in <say> and repair it. Their words and the picture tell which'); if (pictures.length) p.push(`PICTURES, in this order: ${pictures.join('; ')}.`);
  if (job.error) p.push(`${job.error.partial ? 'THE MODEL STANDS, BUT THESE LINES OF YOUR SCRIPT FAILED, so their parts are missing or plain' : 'YOUR SCRIPT STOPPED'}: ${job.error.text}${job.error.line ? `\nin line ${job.error.line}: ${(job.script ?? '').split('\n')[job.error.line - 1]?.trim() ?? ''}` : ''}${job.error.inside ? `\ninside ${job.error.inside}()` : ''}${job.error.held ? `\nthere: ${job.error.held}` : ''}${(job.error.more ?? []).map((x) => `\nline ${x.line}: ${(job.script ?? '').split('\n')[x.line - 1]?.trim() ?? ''}\n  ${x.text}${x.held ? ` (there: ${x.held})` : ''}`).join('')}\nLater errors often only follow from the first. Repair the cause with <edit>, and look whether the same mistake stands elsewhere. In <say> one short sentence.`);
  else if (job.check) p.push(`CHECK YOUR OWN WORK. The person asked: "${job.ask}". Look at the pictures as a strict art director, by the ladder. ${job.grow ? 'Repair what is wrong first, then lift the weakest thing the eye goes to by a clear step: richer parts, truer material, stronger contrast' : 'If the lowest unmet tier has real faults, repair the two to five worst now'}, with <edit>, and in <say> tell in one sentence what you made better. Decide quickly and write; keep what is good. If it is good, answer with <say>fine</say> alone.`);
  else p.push(`THE PERSON SAYS NOW: "${job.ask}"`);
  if (full && !job.light) p.push(job.first ? FIRST : `If this asks for a new thing or for a much better one, then: ${FIRST} Write a whole new <script> for it. If it is a small change after all, answer with edits.`); if (job.light) p.push(LIGHT); else if (!job.error) p.push(CARE);
  return p.join('\n\n');
}

const tag = (text, name) => { const a = text.indexOf(`<${name}>`); if (a < 0) return null; const from = a + name.length + 2, b = text.indexOf(`</${name}>`, from); return { text: text.slice(from, b < 0 ? undefined : b), whole: b >= 0 }; };
const bare = (s) => s.replace(/^\s*```(?:python|py)?\s*\n/, '').replace(/\n```\s*$/, '').replace(/^\n+|\s+$/g, '') + '\n';

export function read(text) {
  const say = tag(text, 'say'), name = tag(text, 'name'), script = tag(text, 'script'), stay = tag(text, 'keep'), edits = [];
  for (const m of text.matchAll(/<{5,}\s*FIND[^\n]*\n([\s\S]*?)\n?={5,}[^\n]*\n([\s\S]*?)\n?>{5,}\s*END/g)) edits.push([m[1], m[2]]);
  return { keep: stay?.whole ? (/game/i.test(stay.text) ? 'game' : 'bank') : null, say: say?.whole ? say.text.trim() : null, name: name?.whole ? name.text.trim().slice(0, 40) : null, script: script ? bare(script.text) : null, open: !!script && !script.whole, edits, broken: /<edit>/.test(text) && !/<\/edit>/.test(text) };
}

/** The present script with the replacements in it. Throws with a text for Claude when one doesn't fit. */
export function apply(script, edits) {
  let s = script;
  for (const [find, put] of edits) {
    let at = s.indexOf(find), n = find.length;
    if (at >= 0 && s.indexOf(find, at + 1) >= 0) throw Error(`FIND occurs more than once: ${find.slice(0, 120)}`);
    if (at < 0) {      // spaces at the ends of lines and the indent of the whole may differ
      const L = s.split('\n'), F = find.split('\n').map((l) => l.trim()), hits = []; for (let i = 0; i + F.length <= L.length; i++) if (F.every((f, k) => L[i + k].trim() === f)) hits.push(i);
      if (hits.length !== 1) throw Error(`FIND was not in the present script: ${find.slice(0, 160)}`);
      at = L.slice(0, hits[0]).join('\n').length + (hits[0] ? 1 : 0); n = L.slice(hits[0], hits[0] + F.length).join('\n').length;
      const was = L[hits[0]].match(/^\s*/)[0], is = find.match(/^\s*/)[0], shift = was.length - is.length; if (shift) { s = s.slice(0, at) + put.split('\n').map((l) => (shift > 0 ? ' '.repeat(shift) + l : l.slice(Math.min(-shift, l.match(/^\s*/)[0].length)))).join('\n') + s.slice(at + n); continue; }
    }
    s = s.slice(0, at) + put + s.slice(at + n);
  }
  return s;
}
