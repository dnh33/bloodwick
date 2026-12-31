# Changes

One number for the whole engine: packages, kit, `orc`, starters and guide. Below 1.0.0 the middle number goes up when something **breaks**, and the last one for everything else.

For agents who bring a game to a newer version: `orc upgrade` in the game's folder shows the parts of this file that the game has not seen. Under **Breaks** stands for each point what it was, what it is now, and what to change in `game/`. Do these one after the other, the oldest version first, and run `orc check` after each.

For those who change the engine: whoever changes something that a game notices writes it under "Unreleased", in the same commit. The parts are **Breaks**, **New** and **Mended**, one line for each thing.

## Unreleased

### Breaks

- **Blood 0.0.26 instead of 0.0.23.** Run `orc doctor --install` once, then `orc upgrade --yes` in the game's folder: it changes `workspace.blood` and `package.lock` by itself. Most games need nothing else. In `game/`, change only what is there of these:
  - `std.bytes.Writer` is gone. Use a `Vec<u8>`: `Vec.new<u8>()` instead of `std.bytes.Writer.new()`, `.push(v)` instead of `.push_u8(v)`, and leave `.into_vec()` out.
  - `{ FULL }` in a pattern was compared with a `const FULL` of that name. Now it is a new name that takes any value, and with `is` nothing tells you. Write `{ FULL: FULL }`. Patterns such as `.Some(FULL)` and `{ left: FULL }` compare as before.
  - `impl<T> Trait for Thing` where `Thing` has no `T` is refused. Leave the `<T>` out.
  - `.sin()` and `.cos()` of an `f32` are more exact: about one value in six is another one in its last digit. If a play in `plays/` ends differently for it, play it again with `orc play` and write down what is true now.
  - A generic function of your own that calls `kit.run<G>` or `kit.run_for_two<G>` needs `G: kit.Game + std.Storable`, and then `kit.Game.about<G>()` instead of `G.about()`. A call with the game's own type, `kit.run<Play>(7, 1)`, stays as it is.
- Each picture had its edges smoothed by itself. Now it settles over the pictures before it and is then sharpened, so the same game looks a little different. Nothing to change in `game/`. Only if the picture jumps to another place while the camera and the clock don't, give `p.cut` another number there, or the old picture shows through for a moment.
- Every picture that `orc` takes was one drawing of its moment. Now it is 12 drawings (4 for the sheets of `orc model`), so that it has come together as it does for a player, and pictures take much longer without a graphics card. Nothing to change in `game/`; `ORC_WARM` sets another number.
- A page without `?level=` made surfaces and lamps cheaper or richer to keep its speed, and worked the light out at up to 1.5 times the screen's size. Now they stay as the level has them and only the size of the light follows the speed: it begins at 0.77 of the screen's size and never goes above it. With `?level=` and in the tools the light has the screen's size (was up to 1.5 times). Nothing to change in `game/`.
- `kit.Picture` has a new field, `bones`. Only a game that writes `kit.Picture { .. }` out itself, not with `kit.Picture.new()`, has to add `bones: []`.
- A word that begins with `skin`, `wax` or `hair` in the name of a model's material, with pictures or without, now means that: light goes into it, or runs along its strands, where it was drawn like anything else. To keep the old look, rename the material. `kit.Stuff` has four new values, `Skin`, `Wax`, `Hair` and `Eye` (by the word `eyeball`; drawn like plain paint so far): a `match` on a `Stuff` needs arms for them.
- With a film the glow stays closer to the light, light from behind draws a thin edge on hair and cloth, and wax lets a little more warm light through. Nothing to change in `game/`; look at a picture of a game that uses `p.film`.
- A phone or a tablet drew on the level of a computer. Now it begins on `low`, draws at most 1.4 million dots and fewer when it can't keep up. `?level=high` asks for more.
- `kit.Look` has a new value, `Fire`. Only a `match` on a `Look` that names them all needs an arm for it.
- `kit.Shape` has a new value, `Liquid`. Only a `match` on a `Shape` that names them all needs an arm for it.
- `kit.Shape` has a new value, `Ground`. Only a `match` on a `Shape` that names them all needs an arm for it.
- `kit.Picture` has a new field, `shades`. Only a game that writes `kit.Picture { .. }` out itself has to add `shades: []`.
- `kit.Picture` has a new field, `tells`, and `kit.Thing` has `own` and `frost`. Only a game that writes `kit.Picture { .. }` out itself has to add `tells: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]`.
- The page now uses the P key: it shows and hides how fast the game runs. A game that asks for `KeyP` gets both, so give its action another key.
- A page gave every visitor the seed 1. Now each visit gets a seed of its own, so `start` is told another `seed` each time. `?seed=`, `orc see`, `orc play` and written plays are as before. A game that wants the same start for everyone uses a fixed number there instead of `seed`, in `fn start`.
- A phone was told that a game needs a keyboard. Now every game gets controls for two thumbs there, and a phone held upright is asked to be turned (under "New"). Nothing to change in `game/` to play. Two things to look at:
  - Words such as "Press Space" stay as they are until the game asks what is in the hand: `if p.words.hands == .Touch { "Tap to begin" } else { "Space to begin" }`. `orc upgrade` brings `game/web.blood`, which tells the game. Only where you changed that file, add `@export("orc_hands") pub fn orc_hands(h: u64, which: u32) { plain.hands<Play>(h, which) }` at its end, with your game's type.
  - A page of the game's own (`assets/page/page.js`) that says nothing of `touch` gets the controls too. With `touch: true`, as before, it has its own and nothing changes. With `touch: false` it gets none, and phones are told of the keyboard as before.
- A page without `?level=` drew on `medium`. Now it draws on `high`, with more lamps and finer surfaces and more work for the graphics card, and `start` is told level 2, not 1. `?level=medium` gives what it was; the size of the light still follows the speed.
- Smooth metal, glass and a clear layer under the open sky took the sky's blue twice: a mirror was bluer than the sky it showed, chrome was blue and brass green on its shaded side. Now they show the sky once, in its own colour. In a closed `p.room` nothing changes. Nothing to change in `game/`; look at a picture of a game with metal outdoors, and take back what you did against the blue, such as a warmer `color`.

### New

- Smoke and fog with depth, which flames light from their own side: `p.smoke(g.seed, "wick", wick, kit.Smoke { age: g.out_for })` is the thread over a candle that has just gone out, which rises, folds and curls, and up to the smoke of a damp fire; `p.fog(g.seed, "floor", at, kit.vec3(4.0, 0.5, 4.0), kit.Fog {})` lies on the ground. Lamps' shadows cut into both, and `p.air` need not be on. In a mirror, a polished floor and the small pictures of `.views` they are missing. A game that asks for neither draws the same as before.
- Hits that are felt: `kit.Impact.new()`, and `g.hit.lands(0.5)` stops what was hit for 3 to 8 steps; what is pressed meanwhile counts afterwards. `g.hit.seen(eye, mut p)` shakes the camera.
- Marks that stay: `p.mark(kit.Mark { .. })` lays blood, soot, scratches or writing on what is there, round corners and folds too, wet or dry, and `kit.facing(out)` turns it to any surface (`kit/README.md`, "Marks that stay"; `docs/examples/marks.blood`). `kit.Picture` has the field `marks` for it, with a default. A game without marks is drawn as before.
- Wounds: a mark on a figure of `p.actor` that goes along with its skin, spreads and dries. `g.bones.mark(mut g.fox, met.limb, kit.Mark { .. }, 4.0, 60.0)` lays it where a blow met, `g.fox.mark(kit.BodyMark { .. })` at any joint, eight on one figure (`kit/README.md`, "Wounds"). `kit.Mark` has `grown`, for the marks of a room too, and a new stain, `.Cut`. `p.less_gore` leaves out blood and cuts. `kit.Actor` has the field `marks`, and figures without any are drawn as before.
- **Every game plays on a phone held sideways, from the first run.** The actions become a stick under the left thumb and buttons under the right one, by the keys they already have; `restart` and the sound lie behind a pause sign, a tap on the title begins, and a card asks whoever holds the phone upright to turn it. `.thumb("go", .Main, "Boost")` in `about` says it by hand, and `p.words.hands` lets the words fit (`kit/README.md`, "On a phone"; `cli/CONTRACT.md`, "Touch"). A computer sees no change. Both starters have words for it.
- On an iPhone the sound of a game is also heard while the phone's switch is on silence. Music from another app ends when the game's sound begins, but not while the game is muted.
- `orc see --phone` shows a game as on a phone held sideways, with the controls.
- The rules can ask where a joint of an actor is, and which limb a blow meets first and how far along it: `orc bones assets/fox.glb` writes the figure's joints and clips into the game's code, then `g.bones.joint(g.fox, "hand.R")` and `g.bones.first(g.fox, from, to, 0.01)`. It is the joint that is drawn, the same in every replay and on both computers of a game for two (`kit/README.md`, "Where a joint is"). `kit.limb` and `kit.first_limb` do the same with places of your own. A game that doesn't ask is as before.
- `kit.Keypad`: a keypad with a code, by keys, mouse or finger (`kit/README.md`, "Locks"). `kit.over` and `kit.over_at` say whether the pointer is on a box of `p.words`.
- `kit.DialLock` and `kit.PinLock`: the dial of a safe, and a lockpick that the player feels for (`kit/README.md`, "Locks").
- `.mouse(.Point).even()` in `about()`: `point_x` is counted in halves of the picture's height, as `point_y` is, so that a place under the arrow is the same in a window of any width. Without it nothing changes.
- On a phone, in a game with `.mouse(.Point)` and an action on `Mouse0`, the stick begins only left of the picture's middle, so that a finger can tap what stands there.
- `kit.Trail` keeps footprints or wheel tracks that fade, and `seen_by` finds the newest that somebody sees (`kit/README.md`, "Footprints").
- `kit.Statuses` keeps effects that last a while, such as cold or poison, by a tag each (`kit/README.md`, "Effects that last a while").
- `kit.PackGrid`: a bag with a grid in which things are laid, moved and turned (`kit/README.md`, "A bag with a grid").
- `kit.Save` and `kit.Saved` write and read a game's values as text and refuse what is cut off, changed or out of its limits. This is only the part below: no game is asked for a save yet, and the page keeps none.
- `kit.LockOn` holds on to a target that stays in sight, and a `kit.Missile` follows it, turning only so fast and passing through nothing (`kit/README.md`, "A shot that follows").
- `kit.cues` and `kit.cues_loop`: a list of things that happen at a step or for some steps, with an easing each. `step` gives what begins now, `progress` how far one is, and it can jump, be kept and go on (`kit/cues.blood`).
- Creatures that see, hear and remember: `kit.Eyes`, `kit.Noise`, `kit.Memory` (begun with `kit.memory()`), and `kit.lit_at` for how much light somebody stands in (`kit/README.md`, "Seeing and hearing").
- `kit.Radar` places what is round the player on a round or square map, and `kit.damage_angle` and `kit.damage_offset` point to where a blow came from (`kit/README.md`, "A map, and where a blow came from").
- `kit.Breath`: running costs breath, it comes back, and whoever has none left has to wait (`kit/breath.blood`).
- `kit.Ease` shapes a number from 0 to 1 (`Linear`, `Smooth`, `In`, `Out`, `InOut`), for `Vec3.mix`, `Camera.mix` and `Color.mix`. `Turn.mix` goes the short way from one turn to another, and `kit.soft(from, to, x)` is a step with a soft start and end.
- One expression can hold some 500 calls in a chain, as in `kit.about(..).model(..).model(..)`. Before, Blood refused it from about 190 on.
- What a camera crew does, for a scene told in shots: in `kit.Shot` a move that sets off and comes to rest (`eases`), a camera held by hand (`hand`), a horizon that hangs (`leans`), a focus of its own (`open`, `sharp`) and one that is pulled from one thing to another (`pulls`, `pull_at`, `pull_in`). `p.film = g.scene.focused(shots, p.film, p.camera, p.between)` sets the focus. `kit.mm(85.0)` is a lens in millimetres, and `a.jumps(b)` finds cuts that look like mistakes, for a test of the game (`docs/examples/short-film.blood`). Shots that don't ask for any of it are as before.
- `glass: 1.0` in a `kit.Film` or a `kit.Shot` is a true lens: what is close before it melts away as what is far behind does, one looks through its soft rim, and it grows up to three times as wide. Without it nothing changes.
- Small pictures through a second camera, for monitors and the like: `.views(6, 320, 240)` in `about`, `p.look_through(n, camera)` in `draw`, and `screen: .Some(n)` on the thing that shows picture `n` as light of its own. One is drawn anew per picture, more simply than the main one, and the others keep what they showed; on the low level and phones they are half as large. A game without `.views` draws as before.
- A game can name places to get ready, `.place("cellar")` in `about` and `fn draw_place`: each is drawn once behind the loading page, so that coming into it makes no drawing program and the picture does not stand still. `orc see --late` says how many programs were still made, and `window.orcLate` on the page.
- The loading page is the game's name, or its logo from `assets/page/logo.svg` (or `.webp`, `.png`): first without colour, and the colour rises through it with what is really loaded, the graphics card's programs and the first picture included. Each part counts as much as the time it takes on this visit, so the colour rises about evenly on a fast line and on a slow one. It never goes back (`cli/CONTRACT.md`, "A page of the game's own"). In such a page `comes(part)` counts all that, too, and is 1 only when the game begins.
- Every lamp lights: `.every_lamp()` in `about` for rooms with up to 256 lamps, candles and glowing things (96 on low), where only the 4 to 16 that count most did (`kit/README.md`, "Every lamp in a room"; `docs/examples/lamp-lit-restaurant.blood`). Without it nothing changes.
- Sharp shadows of the sun on one thing: `p.sun_closeup = .Some(kit.Closeup { at, radius })`, for a product, a hand, a basket of wire. Sharp where things touch, softer the farther away, on every level.
- Hidden walls: a `kit.Thing` with `unseen: true, stops_sun: true` isn't seen, but the sun doesn't come through it, so that a room without its front walls and ceiling is lit through its windows only.
- A game's own surface pictures, such as photographed wood, tiles or cloth, on boxes, cylinders, own shapes and models without pictures, at their true size: `.covering(kit.Covering { .. })` in `about`, and `covering: .Some(0)` on a `kit.Thing`. They stay as large while the thing grows. Without it nothing changes.
- `orc publish --one-file` takes a page of the game's own (`assets/page/page.js`) along, with its scripts, styles, letters and pictures.
- A `kit.ground` keeps a second number for each corner, by `mark`, `mark_at`, `set_mark` and `fade`: how trodden or how wet it is. A surface of the game's own finds it as `o.mark`.
- `frost: 0.6` on a `kit.Thing` lets ice crystals grow over glass, metal or anything else, from the first stars to white all over (`kit/README.md`, "Frost"). A game that uses it nowhere pays nothing.
- Faces crease and flush: `creases: 1.0` on a `kit.Thing` folds its skin where the shapes in `bends` press it together, `flush` brings blood into it or takes it away, and `left` gives the left half numbers of its own. `node engine/art/creases.mjs assets/head.glb` draws the folds out of the model's own shapes. `kit.Face` lets one side come late and a smile stay (`kit/README.md`, "A face that creases and flushes"; `docs/examples/changing-face.blood`). A game that uses none of it draws as before and pays nothing.
- Ground that keeps what happens to it: `kit.ground`, `press`, `raise`, `change`, `fill`, and `p.ground` draws it. Up to 512 by 512 heights stay on the graphics card, and only rows that changed are sent again (`kit/README.md`, "Ground that keeps what happens to it"; `docs/examples/tracks.blood`).
- A lamp can shine in a cone, as a torch or a headlamp does: `aim`, `cone` and `soft` on `kit.Lamp`. With shadows, in smoky air and in a figure's hand, too (`kit/README.md`, "A torch or a headlamp"). Without `aim` a lamp is as before.
- A surface of the game's own, in WGSL: `fn surface() -> str` beside `meshes`, and `own: .Some(0)` on the things that have it. It knows the place in the world, the way to the eye and the sun, the size of a pixel and eight numbers from the game (`p.tells`), and changes colour, roughness, metal, relief, glow and soft light (`kit/README.md`, "A surface of your own"; `docs/examples/own-surface.blood`). Games without it have the same shaders as before.
- Many lamps can throw shadows: `casts: true` on a `kit.Lamp`, and `clear` for what is too near to it to throw one. Up to two on low, eight on medium and twelve on high, as far as the picture's places for lamps go. Without it a lamp lights as before, and costs what it did.
- A figure on a polished floor no longer stops the game ("it stands inside a pass").
- What goes with a figure's joint: `p.sprite_on` for sparks and smoke at a hand, `p.line_on` and `p.tether` for a line of light from one joint to a place or to another joint, `p.lamp_held` for a lamp that turns with the hand. `p.lamp_on` stays upright as before.
- `see` in a play: `orc check` draws the picture of that moment, or of `see at 10s NAME`, and looks for broken shaders and an empty picture in it, so that a fault late in a game is found, too. A moment is drawn once: between two looks at different values of a page belongs a `wait 1`, and a look that is left out is named. `--save-shots` keeps the pictures in `.orc/check/`. Plays without it are as before.
- Writing in the world: `p.sign(kit.Sign { .. })` for gauges, names over doors and words on a wall. With `lit: true` it is ink that takes the light of the place, shadows of lamps included; without it, it shines like a screen.
- `orc see` says how many of a picture's lights found room, for the others light nothing. `orc upgrade` brings it. Only where you changed `game/web.blood` yourself, put these two lines before the one with `orc_words`: `@export("orc_drawn")` and `pub fn orc_drawn(h: u64, mut out: [u8]) -> u32 { plain.drawn<Play>(h, mut out) }`.
- `orc new` takes a folder that holds only what `npx skills add` puts there.
- Light in the air (`p.air`) can show further off than 9 m: `reach: 32.0` for the shafts of a long nave. Nothing changes without it.
- Puddles and damp stone: `wet: 0.4` on a `kit.Polish` lays water on the floor that mirrors, also on rough stone that mirrors nothing by itself. Without it a polished floor looks as before.
- Figures (`p.actor`) throw shadows in the light of lamps with `casts`, and with `p.figures_by_flame = true` in that of flames, too; before, only in the sun's. `casts: false` on the actor leaves them out.
- A side of a lamp's shadows is drawn again only when something on it has moved. A flame in a room where nothing moves no longer costs that work.
- `orc make NAME` makes a model out of a short script, `models/NAME.py`: boxes, turned, forged and cut parts or shapes out of formulas, each worn and dirtied, with fine cracks, pits, grain and weave that cost no triangles, with pictures painted by strokes for an icon, a sign or a page, and with joints and clips for a figure. It writes `assets/NAME.glb` and judges it as `orc model` does. It needs no Blender, Python or compiler; the first time fetches 20 MB. A script runs shut in, without files, network or programs. The guide is `engine/docs/models.md`.
- `orc bench` opens a page where you say or type what you want and a model grows: Claude writes the script, looks at pictures of the result and mends it, and a button puts the model and its script into the game. It asks through the Claude Code that is signed in on your computer; `orc` brings no account and no key.
- Two can play one game over the internet, each on a machine of their own: `fn pairs`, `fn seen_by`, `Input.other`, `Sound.theirs` in the kit, `cli/web/pair.js` on the page, and six functions in `game/web.blood` (`orc_two` to `orc_drop`; copy them from a new game). Games for one stay as they are.
- A page can set numbers, choices, switches and colours in a running game, from the game's own page or from one that shows it in a frame: `.number`, `.whole`, `.choice`, `.flag`, `.color` and `.listens_to` in `about`, `fn set_from` in the game, `set NAME VALUE` in a play. Only what the game names gets in, only from sites that it names or its own, and never in a game for two (`cli/CONTRACT.md`, "Values"; `docs/examples/made-to-measure.blood` and its page). For a game made before, add this line to `game/web.blood` (new games have it): `@export("orc_set") pub fn orc_set(h: u64, which: u32, value: f32) -> u32 { plain.set<Play>(h, which, value) }`
- A game's page can say `alone`: then keys and mouse do nothing in the game, and only what the page itself holds counts, for a title with a menu of its own.
- `p.polish` lets a flat floor mirror what stands on it, softer the rougher the floor is (`kit/README.md`, "A polished floor").
- `p.touch` (0 to 1) gives things small shadows where they touch, so that a finger or a book no longer seems to float (`kit/README.md`, "Where things touch").
- `coat` and `coat_rough` of a `kit.Thing` lay a clear layer over it that shines by itself: wet stone, lacquer, sweat (`kit/README.md`, "A clear layer"). It is drawn by a shader of its own, so a game without it pays nothing.
- `smooth: true` on a `kit.Thing` leaves out the fine unevenness, spots and wear that the kit gives to all that is `Plain`, for products and clean studios (`kit/README.md`, "Perfectly even").
- On `low` neither of the three (`p.touch`, `coat`, `p.true_shine`) is drawn.
- `p.true_shine` makes rough metal as bright as it should be and calms the sparkle of fine relief. `docs/examples/close-light.blood` shows all three.
- `kit.liquid` is a surface that ripples and gives way, drawn with `p.liquid` (`kit/README.md`, "A liquid that gives way"). `docs/examples/still-room.blood` shows both.
- `orc check` reads the shaders for maths that an iPhone or a Mac may work out differently, which no test in Chromium shows, and says LOOK: `smoothstep` with its edges the wrong way round, `pow`, `sqrt` or `log` of a number that can fall below 0, and a loop that comes after a `discard`. It judges only what it can work out from the text. The kit's own shaders are clean.
- `ORC_STEP_PATIENCE` lets one step of a play take more than 15 seconds, for a game with large models on a computer without a graphics card, and `ORC_SIDE` says how many plays `orc check` runs side by side (`cli/README.md`, "A slow computer").
- `p.cut` says that this is another place. `ORC_MOVING=1` lets the game play on between the drawings of one picture, which shows what smears.
- `p.effort` (0 to 3) says how much work goes into a picture, whatever the level, and `p.sharp` (0.5 to 1) how large the light is worked out.
- Things that the camera can't see are no longer drawn, so the triangle counts that the tools report are lower.
- `kit.Thing` has `bends`, how much of each of a model's first eight shape keys, and `sways`, how far what is loose on it moves by itself. Loose is what the alpha of the model's corner colours says (`kit/README.md`, "What bends by the game's numbers").
- A model with a skeleton can be posed by the game: push one `kit.Bone` for each joint into `p.bones` and give the thing `bones: .Some(first)`. 1365 joints in one picture at most.
- `p.flame(at, color, reach, bright, size)`, or `flame` of a `kit.Lamp`, is a lamp that throws shadows. The ones that count most do: one on low, two on medium, three on high. Figures throw none, and `p.lamp` is as it was.
- `p.room = .Some(kit.Room { low, high, middle })` says that this is a closed room: what is smooth in it mirrors the room and not the sky.
- In a room, from effort 1 on (the medium level), walls give light back to what is near them, and smooth things mirror what stands in the picture.
- `p.air = kit.Air { thick: 0.02 }` is air that light shows in, around lamps and as shafts of the sun.
- `p.film = kit.Film { .. }` develops the picture as film: the tone curve AgX in place of the kit's own, a little of every light strays in the glass, lamps are as strong near them as real ones (so set `exposure` and the lamps anew), there are 6, 8, 12 or 16 of them by effort, and it has `grain`, `corners`, `fringe`, `colour`, `hard` and two tints. `p.vivid` belongs to the kit's own curve and does nothing with a film.
- With a film, `focus` and `open` make what is nearer or farther soft and `shutter` draws out what moves, from effort 1 on.
- `focus: 0.0` in `kit.Film` is sharp on what is in the middle of the picture.
- `?pace` in the address shows the readout from the start. For the size of the light to stand in it, add this line to `game/web.blood` (new games have it): `@export("orc_sharp") pub fn orc_sharp(h: u64, mut out: [f32]) -> u32 { plain.sharp<Play>(h, mut out) }`
- The same picture in several models of a game is decoded once and lies on the graphics card once. A game whose models share their pictures starts sooner and takes less of the card's memory, and looks the same.
- `orc publish` packs a game's models and sounds. What several files have in common is kept once, in `packed/`, numbers are laid out so that gzip finds what repeats, and the page puts every file together again to the byte before the game sees it: a much smaller download, the same pictures. `--no-pack` leaves the files as they are.
- A large mesh is drawn in patches, so that a view leaves out what it doesn't see, and the triangles of every mesh but glass come in an order in which the card shades each corner far less often. Pictures look as they did.
- A sun map that nothing in the picture looks into isn't drawn.
- Glass, dust and smoke are drawn in fewer passes.
- F9, or `?bench` in the address, measures for some seconds what a picture costs on your computer and writes it over the game, pass by pass where the browser and the card tell. A game that asks for `F9` gets both, so give its action another key.
- `p.closeup = .Some(kit.Closeup { at, radius })` names a place, such as a face or a hand, on which the shadows of the strongest flames are worked out finely: two flames on high, one on medium, none on low.
- In a room the pictures of a model are read a little finer than before, so that small marks on it stay sharp from afar and where the light is worked out smaller than the screen.
- Skin keeps its colour where a light stands high over it, where it turned grey, and only the edge of the shade glows. Hair shines less, about as a path tracer draws the same strands.
- `orc model --measure FILE.glb FILE.glb` only measures, many models at once and in a moment, without the engine and without a browser. It says that nobody has seen them.
- `orc see` names words that run out of the box they begin in, or out of the picture, and by how much. It measures them where they are drawn, with the real letters.
- Figures have faces: `g.man.shape("smile", 0.8)` brings a shape key of the figure's file, softly and on top of its clip, `shape_in` does it as fast as you say, for a mouth that follows a voice, and `g.man.blinks(["blink"])` lets it blink by itself (`kit/README.md`, "Figures"). `orc check` tells of a shape that no figure's file has. For those who pose figures themselves: `figure.Act` has `shapes`, and `figure.Body` has `lacks_shape`.
- `kit.spring(at)` and `kit.spring3(at)` follow a goal with weight: they start softly, never jump and don't swing past it from rest.
- Figures and faces stay clear while they move: the painter now knows where each point of a figure, of a changing shape (`bends`) and of what sways was in the picture before. Up to now it took a figure for one that stands still, and a face for one that never changes, and smeared both. The shutter of a film draws them out by the same measure. Whoever paints figures with their own pipelines gets it with `figure.Crew.new_moving` and `Crew.was_slot`.
- More than 24 actions in `about` are told with their number and the name of the first one too many, and so are two with one name or one that no action may have. Before, the game stopped with a bare assert.
- `About.add_models(["a.glb", "b.glb"])` adds many models in one call, and `orc check` says how to split a chain that is too long for Blood (`nesting exceeds maximum resolve depth`).
- `orc speed` measures how many pictures a second this computer's own graphics card draws and how much of the processor the game takes (on a Mac, leaving out what other programs disturbed). Loads the real card fully: ask the person first, and never run it on a stranger's game.
- `orc check --tests` looks only at types, rules and the game's own unit tests, without a picture and without the plays: for tuning a game's numbers.
- `.font("NAME.ttf")`: letters of the game's own for its words, from a .ttf in `assets/`, with a line in CREDITS.md as for every file. Without `.font(..)` everything is as before.
- `p.words.width(5.0, "text")` tells how wide a text comes out, so that a box can be made to fit it: `p.words.width(5.0, says) ?? 60.0`. Before, games could only guess, and words ran out of their boxes.
- `shaded: false` on a `kit.Thing`: the shadows of others don't fall on it, neither the sun's nor those of a flame. For a sea of clouds below the game, which looked like snow with the sharp shadows of what floats above it. Without it everything is as before.
- `kit.Lessons` is a quick tutorial: a row of lessons, each done once in the game itself. The game says how much of the one that is on is done; the kit says when it begins, when it is done or skipped, and when somebody is stuck, and `show` draws it. `kit.aside` says how far to the side something lies, for an arrow. How to use it stands at the top of `kit/lessons.blood`.
- A room can be heard: `.echo("hall", kit.Hall { wide, high, deep })` in `about` works out how it answers, from its size and what its walls keep, and `s.room(.Own(0), kit.Around { wet: 0.4 })` in every step puts the ears into it. `open` in `kit.Around` lets only low tones through, as under water. Games without an echo sound as before, but for the next two lines.
- `behind` in `kit.How` says how much stands between a sound and the ears, and `.close("breath")` lets one be heard past the room.
- A sound with a place is a little duller when it lies behind one's back.
- `.cut("step1", "steps.wav", 0.5, 0.35)` plays one of many short sounds in one file, which is fetched and unpacked once.
- The shadow of somebody who isn't seen: a `kit.Thing` with `unseen: true` is never drawn and throws no other shadow, and `p.shades.push(kit.Shade { from, at, radius, deep })` throws its shadow on what lies behind it. For the player's own body in a first-person game, or a shadow that goes its own way. It costs one shadow picture on every level, two at most count, and a picture without any is as before.
- Hair as thin as ribbons no longer shimmers: a ribbon (its short edge under a third of its long one) in a material named `hair` is turned to the eye, drawn at least a pixel wide and counts as much as it covers. A model without such ribbons costs nothing more.
- `kit.gaze`: eyes that hold and jump as living eyes do.
- A material named `eyeball` is an eye: its picture is laid over the ball from the front with the pupil in the middle, the iris lies deep behind a clear cornea, the film of tears mirrors the flames, and lids and lashes throw their shade on it.
- `p.fire(seed, name, at, kit.Fire { .. })`: a flame with depth, from a candle to a hall that burns. `kit.Sprite` has two new fields for it, `bed` and `wild`, which are nothing for all others.
- `p.least` (0.4 to 1): the share of the size below which the light never gets while the computer can't keep up.
- A game can bring a page of its own, `assets/page/page.js`: it draws words and signs, holds actions and can pause the game (`cli/CONTRACT.md`, "A page of the game's own"). On a phone, files from `assets/light/` come in place of those with the same name.
- A sturdier start: what doesn't come is asked for again three times, then the page loads itself anew once, then it says so with a "Try again" button. A game no longer begins without a picture, model or script that got lost, so `orc_file` gets `ok` 0 only for a file that isn't in the folder, after the start and in the tools. The game's own letters and its sounds may still be missing.
- On the low level a colour picture without relief, something painted or written, is kept at 1280 dots and not 512, so that it can be read.
- A thin thing close to a wall throws a whole shadow from a flame and no dots.
- `docs/looks.md` shows how an opponent of stone or metal is made that moves, a golem, a statue or a robot: stiff parts that hang on each other, sculpted with Node alone. `AGENTS.md` of a game, `orc model --help` and the kit's README lead there. It says plainly that people and animals can't be made this way.
- `.preload("NAME")` in `about`: the page fetches and reads that sound, or works it out, behind the loading page, so that the first word or a scare in the first second is heard in its step. Before, one that was asked for first and wasn't ready within a quarter of a second was left out. Without it nothing changes. In a browser `orcSound.stats()` counts what was asked for, begun, too late and missing.
- `kit.scene(18.0)` begins a short scene told in shots (`kit.Shot`: from where, at what, which lens), with hard cuts between them. `passed` gives a cue in its one step, `part` moves a light or a door, `step(true)` skips it through a moment of dark, `calm` keeps the camera still, and it ends with a cut to what the player sees (`kit/scene.blood`).
- `orc see --film --sound` is a film with everything that the game asks to be heard: the sounds are played by the same code as in the game, with its rooms, walls and places, and mixed at the end. A film that is ended early has none.

### Mended

- The glow of a flame in a candle (`Stuff.Wax`, or a material whose name begins with `wax`) ended in a straight line 6 cm below the top. Now it fades out down the wax. Nothing to change in `game/`.
- A camera whose horizon hangs lost that when what it looks at stood beside the middle (`aside`). Now it keeps it.
- The first start took longer than it had to: the shader for things held all of its light three times, twice of it for glass alone. Now it is there once, and Microsoft's shader compiler, which Chrome uses on Windows, takes about half as long for it. Pictures are the same to the dot.
- In a game that looks with the mouse, the view could suddenly jump round while one walked and turned, in Chrome and Edge on Windows: the browser sometimes tells of a large movement that nobody made. Now the page asks for the mouse's raw movement, which has none of that, and takes the plain one where a browser has no raw. The system's own pointer speed and acceleration no longer count in it, so the view may turn a little faster or slower than before for the same hand. Nothing to change in `game/`; a page of the game's own that calls `requestPointerLock` itself should use `resume()` or ask with `{ unadjustedMovement: true }`, too.
- A page of the game's own can show an `.svg` picture and import an `.mjs` script in `orc play` and `orc see`: orc now names their kinds.
- `orc see --no-words` left standing what a page of the game's own shows over the picture. Now it is the game alone.
- `Snow` had a soft blue edge to its shade in the shaders, but nothing ever switched it on, so it was lit like chalk. Now light wanders a few centimetres in it, in the sun and, with a film, near lamps. Nothing to change in `game/`; look at a picture of a game that has snow.
- The very first start of a game took seconds longer than needed, because the graphics card made its drawing programs one after another, and some only when all files were there. Now it makes them side by side while the files load.
- The sea, and what a polished floor mirrors, threw their pixels away before they were done. Safari can make bright dots of any colour of that on an iPhone or a Mac. Now they do it last. Nothing to change in `game/`; a game with shaders of its own runs `orc check`.
- With `p.closeup`, a false shadow could flash for one picture on a face or a hand beside a flame that moves a little: its fine shadows were drawn from the flame's new place and read from the old one. Nothing to change in `game/`.
- On a graphics card that can't keep up, three or four pictures waited in a row, so the view followed the mouse that much later. Now two at most are on their way. The readout under P gives the card's own time for one picture, without the waiting, and the size of the light goes by that number too.
- When the size of the light changed to keep the speed, all pictures of the screen's size were made anew as well, and what was seen before was lost: a hitch, then rough edges for a moment. Now only the light's own pictures are made anew.
- With `shutter`, a quick turn blurred the whole screen with 28 looks for each dot. Now it takes as many as the blur is long, 9 at least.
- A game with many large pictures could end with a trap while it loaded, most of all on `high`: all of them waited in the game's memory for the first picture. Now the page hands them to the graphics card on the way.
- The same could happen with large models, whose corners still waited for the first picture: eleven of 1.6 million corners each stopped it. They go to the card on the way now, as soon as 24 MB wait instead of 96, so loading takes less memory, too. `orc play`, which has no card, no longer keeps any of it.
- `orc see PLAY --strip N` of such a game ended with "the object number .. is taken", because the play is begun twice and the first game's pictures still lay on the card. And drawing commands that make no sense now also stop the page with a message when they come while the game loads.
- A see-through material (`BLEND`) with a roughness near 1 mirrored the sky and the lamps like glass. From 0.9 on it mirrors less now and from 0.98 on nothing, so it can be ink or shadow in the air.
- A model with a normal picture could show bright and black blotches where a lamp only grazed it: there its own shape decides now, not the picture.
- The effects of rooms, flames, smoky air and a film's lens, and the shapes of models that bend, took about 200 MB of the graphics card's memory on `high` in a window of 1920 x 1080, also in a game that uses none of them. Now each takes its place when a picture first uses it.
- A sound that was still being made when the tab was hidden or the game paused could be heard long after its moment. Now it is let go.
- `orc publish` stops at a packed file that it can't open, or not to the end, instead of passing over it when it looks for private things.
- `orc publish --one-file` tells of the engine's surfaces that it leaves out only where the game may want one.
- `CREDITS.md` of both starters says that "nothing by others" is about the game's own files, and Sun Court's says which ten models have pictures in them.
- Without JavaScript a game's page says what is missing. Before, it stayed black.
- "Click to begin" is true in a game that looks with the mouse: the first click takes the mouse and, where the action `begin` has `Mouse0` among its keys, also begins. Before, it took a second click. After Escape a click only takes the mouse back, as before, and so does the first one in every other game.
- Two buttons of the mouse at once: each one is held for as long as it is down, in any order. Before, the second one was lost, and the first one could stay held after both were up. What was held also ends when the page gives the mouse back or its tab is hidden.
- `orc upgrade` says, where it finds nothing to do, that a newer orc may be out and how to get it.
- `orc play --auto --write` also keeps `wait` lines that you put behind the end of the play, and what you expect after them, and it looks at the file before it builds the game.
- `orc check` writes the numbers of a failed unit test as one writes them, 1.5 and 999 instead of 1.50000000e+00 and 9.99000000e+02.
- `orc check`, `orc play` and `orc publish` give loading a game's files 60 seconds of its own and say so when that isn't enough, with the file it was at. Until now it counted as a part of the first step, so that large models on a busy computer were called a loop that never ends after 15 seconds. A step still has its 15 seconds.
- `orc check` shows mistakes of form first, and says when names that are missing elsewhere may only follow from them: one wrong bracket could stand in the middle of thirty other messages.
- `AGENTS.md` of a game says that files are read one at a time, because many agents' tools cut a long output off, and a file above 30 KB in parts.
- `docs/blood.md` and `kit/README.md` show how a small helper for an own shape is written: as a `fn` beside it, because a closure kept in a `let` cannot use the local values of the function around it.
- `AGENTS.md` of a game says how a failed unit test shows its values, and what to tell a person about a game that looks with the mouse: click the picture first, and Escape gives the mouse back.
- `docs/looks.md` says when words need a dark box behind them: over anything bright or busy. Before, it told games to use none at all, and white words on clouds could hardly be read.
- Flames that count nearly the same no longer take each other's shadows from one picture to the next, which made candles and the floor under them flash. A flame keeps its shadows until another counts half as much more, and then they change hands softly in 0.6 seconds.
- `engine/art/sculpt.mjs` names the bounds of a model as they are in the file. Before, they missed the rounded corners by a few hundredths of a millimetre, and a material's name with letters such as ö put the data off the step of four bytes that glTF asks for. Shapes and pictures stay the same.
- `kit/README.md` says how many own shapes a game may have (hundreds), and that an empty one does no harm.

## 0.1.1 (2026-12-28)

**Still an early version: experimental, not stable yet, and its graphics are still growing.**

This version is about looks, and `orc` now also runs on Windows. We made a game of our own look better, and what we learned from it is in the engine now. Nothing in `game/` has to be changed. What is made of `.Limestone` or `.Leaves` looks different by itself, see Mended, which also names the way back. Leaves, mist, old stone and fuller colours come only when a game asks for them.

What we have not tried is the same as for 0.1.0 below, with two differences: the normal map seen from very near is mended, and Windows is tried on one computer. We ourselves still test on Linux. Many leaves and baked models cost more to draw, and how fast that is on ordinary computers we don't know either.

### New
- Pictures of surfaces that the engine brings along: `.Limestone` and `.Leaves`. A game asks for them as for every stuff, `p.of(.Limestone)` after `p.box(..)`, and has no file to load. `seed: 1` and so on in a `kit.Thing` lets equal things look different.
- Low mist: `p.mist` (0 none, 1 so thick that one sees about 10 m at its level), `p.mist_level` (the height at which it lies, in metres) and `p.mist_high` (so many metres higher about a third is left). None unless a game asks.
- Colours in the corners of own shapes: `m.painted(at, normal, kit.rgb(0x4F7233).light())` instead of `m.corner(at, normal)`, times the thing's `color`.
- Hedges, bushes, treetops, ivy and grass out of real leaves: `kit.leaves_on(body, kit.Leaf { .. }, 7)`, `kit.ivy_along` and `kit.tuft` make shapes for `meshes`. Draw them with `stuff: .Leaves, thin: true`, and the sun shines through.
- Limestone that has stood outside for long: `old: true` in a `kit.Thing`, or `p.old()` after `p.of(.Limestone)`. Rain streaks, lichen, dirt in its corners and moss on what looks up.
- Darker darks and fuller colours: `p.vivid = 1.0` in `draw`. 0, exactly as before, unless a game asks. Shade gets darker and bluer with it, dark skin and dark wood nearly black: so raise `p.shade` by about 0.1 and take a less blue `p.sky`, and look at your darkest scene with `orc see`.
- Every game brings the sculptor along: `engine/art/sculpt.mjs` makes models from formulas and bakes colour, relief, roughness, metal and dirt into one `.glb`, with Node only and in seconds. `node engine/art/milestone.mjs` in a game's folder is a whole example. Nothing in a game changes by itself.
- A guide to looks, `engine/docs/looks.md`: what gives a beginner's work away, how large and how rich things should be, how to sculpt and bake them, numbers for light and air, and how to look and mend. `AGENTS.md` of a game leads to it.
- `orc` runs on Windows 10 and 11 (x86-64), with the same commands. It is tried on one computer with Windows 11, where Slipstream has also been played in Brave. Its tools lie in `%LOCALAPPDATA%\orc-blood`.
- A new game has a `.gitattributes`, so that Git on Windows leaves every file as it is. A folder that has one already counts as not empty for `orc new`. In an older game that is also worked on with Windows, write the two lines `* text=auto eol=lf` and `/engine/** -text` into that file.
- What Blood keeps of its builds stays below 5 GB, or what `ORC_CACHE_GB` or `~/.config/orc-blood/cache-gb` says: after a build, `orc` removes what belongs to deleted folders and then what was not used for longest. `orc doctor` says how much it is, and `orc doctor --clean` clears it. What 0.1.0 has left there counts only from the next build of its game on, and what belongs to games you have deleted since stays. To be rid of that, delete the folder `cache` in `~/.local/share/orc-blood` once, while no `orc` runs: the next build of each game makes its part anew and takes longer. On Windows this is untried.

### Mended
- `orc doctor` notices when a computer has no Git, and says how to get it. Until now it passed, and the first build then blamed the network.
- `AGENTS.md` of a game says how a win is recorded with `auto()`, and what to tell a person who has never used a terminal. The agent also tells them what `orc check` did not check, above all when the unit tests could not run.
- `orc doctor --install` names no percentage when the server doesn't say how much is coming, and says how much room the tools take on the disk.
- `orc check` says it when Git changed the ends of the lines in `engine/`, once for all files, and no longer calls each of them changed by hand.
- `orc publish` also finds the folder of somebody whose name has letters beyond a to z.
- `orc new` takes a `.GITIGNORE` in capitals for what it is on Windows and most Macs, the same file as `.gitignore`, and doesn't write over it.
- The relief of a model's pictures no longer drops out in whole triangles when one looks at it from very near.
- `.Limestone` and `.Leaves` look like real stone and real leaves instead of a worked-out pattern. You see it in every game that uses them, also on a model or a figure whose material has such a name (`limestone`, `sandstone`, `leaves`, `hedge` and so on) and no pictures of its own. Nothing has to be changed. For the old look: `p.pictured = false` in `draw`, which brings the patterns back for the whole picture.

## 0.1.0 (2026-12-27)

**Early version. ORC BLOOD is experimental and not stable yet, and its graphics are still growing.** Not stable means: things may change from one version to the next, also how the same game looks. This file then says what changed, and `orc upgrade` brings a game along.

This is the first version. With it a coding agent can make a small 3D game, and you play it in your browser.

What we have not tried, and what is rough:
- **The whole way on a Mac**, from the clone to the open game as README.md describes it. Parts of it ran before this version on a single Mac, with an M4: `orc doctor`, the tests, and both games. We work and test on Linux. Windows isn't supported.
- **Firefox.** All our tests run in Chromium. In Safari 26.5 on a Mac, Slipstream has been played, with picture and sound as they should be; more than that is not tried there. Games need WebGPU, and a current Chrome or Edge is the safest choice.
- **Phones and tablets.** There is no touch control, so the two games can't be played there, and no gamepad either.
- **Speed** on ordinary computers. The tests draw in software, and that says nothing about it.
- **How good a game becomes** when an agent works alone from one sentence. That is not shown yet, so look at it, play it, and say what should be different.
- **A model with a normal map, seen from very near.** At about a metre, for some models already at two, whole triangles can lose their relief. That is not mended in this version.

### New
- The kit that games are made of: models, figures that move by the clips in their file, light and shadows, sounds and music, words and bars on the screen, walking and jumping, simple solids, a camera that follows. `kit/README.md` shows it with a whole small game.
- The command `orc`, which begins a game, checks it, plays it, takes pictures of it, measures its sounds and models, and makes the finished folder. `orc help` names everything.
- Two games to play and to build on: `space` (Slipstream) and `arena` (Sun Court).
- For agents: a skill in `skills/orc-blood/`, `llms.txt`, a guide to the language, and an `AGENTS.md` in every new game.
- The engine has a version. `orc --version` and `orc doctor` say it, `orc new` writes it into the game, and `orc check` says how the engine in a game stands to this one.
- `orc upgrade` brings a newer engine into a game. It shows first what would change, runs `orc check` afterwards, and goes back if that fails.

### Breaks
Only for a game begun before the engine had a version (`orc check` says "from before 0.1.0"). `orc upgrade` works for it too. Its `AGENTS.md`, `CLAUDE.md` and `GEMINI.md` stay as they are when they differ, because nobody can say who changed them: the new text lies in `.orc/upgrade/`.
- `step` takes a third thing, what is to be heard. In `game/game.blood`, in `impl kit.Game for Play`, it was `fn step(mut g: Self, i: kit.Input)` and is `fn step(mut g: Self, i: kit.Input, mut s: kit.Sound)`. A game without sounds leaves `s` alone.
- The folder `assets/engine/` belongs to the engine. A game could have files of its own in it, and now `orc check` refuses that and nothing in it is loaded. Give the folder another name, and change that name wherever `game/` asks for the files.
- `orc play` and `orc check` also notice a missing file that only the very last picture of a play asks for. A play that passed before can fail for that: put the file there, or take its name out of the game.
