# kit: what small games are made of

**What can't be guessed:**
- **Metres**, seconds, radians. `kit.degrees(30.0)` turns degrees into radians. Only two things take degrees: the lens of `kit.camera(from, to, 50.0)` and `Follow.lens`. The field `Camera.lens` itself is in radians.
- **Up is +y, ahead is -z, right is +x.** Yaw 0 looks ahead, and a positive yaw turns to the left.
- **Triangles run against the clock** seen from their front. The back isn't drawn.
- **A step is 1/60 s, always** (`kit.STEP`). A game never sees a clock. Chance comes from `kit.dice(seed, "name")`. So the same seed and the same keys give the same game.
- Sizes are whole sizes: `kit.block(middle, size)`. Only a radius is a half.
- Blood has no `+` for structs: `a.plus(b)`, `a.minus(b)`, `a.times(2.0)`.

Everything in `kit` is plain numbers: no graphics, files or network (`caps: []`). `kit/plain` paints; games don't call it.

| File | What | In short |
|---|---|---|
| `vec.blood` | Places, directions, turns, a soft step | `kit.vec3(0.0, 1.0, -5.0)`, `kit.way_of(yaw, tilt)`, `kit.turn_about(axis, angle)`, `kit.soft(0.0, 1.0, x)` |
| `solid.blood`, `tilted.blood` | Ball, block and cylinder, turned any way, and ramps; touching, distance, rays, and balls that fly | `coin.touches(hero.body())`, `kit.ray(eye, way).first(level, 50.0)`, `kit.ray(shot, way).first_ball(0.1, level, 0.5)` |
| `zone.blood` | Places that notice who comes and goes | `finish.look(0, hero.body()) == .Entered` |
| `walk.blood` | Walking and jumping with forgiveness, riding on what moves | `hero.step(want, i.pressed(JUMP), i.holds(JUMP), level)` |
| `camera.blood` | A camera that stands, one beside a panel, and one that follows | `kit.camera_beside(from, to, 50.0, 0.5)`, `kit.follow(hero.at, level)`, `eye.step(hero.at, i.now.look_x, i.now.look_y, level)` |
| `mesh.blood` | Box, ball, cylinder, plane, and own shapes, as triangles | `m.quad(a, b, c, d)` |
| `leaves.blood` | Hedges, bushes, treetops, ivy and grass out of real leaves | `kit.leaves_on(body, kit.Leaf { long: 0.2, many: 60.0 }, 7)` |
| `ways.blood` | One way round tables, up stairs and ramps, through doors, for a whole crowd | `g.ways.lead_to(goal)`, `g.ways.from(at)`, `g.ways.far(at)` |
| `apart.blood`, `herd.blood` | Walkers that keep out of each other and come to rest round a goal | `kit.apart_all(0.4, places)`, `let go = g.herd.step(g.ways, places)`, `g.herd.looks(k)` |
| `picture.blood` | What one picture shows | `p.solid(level[0], kit.rgb(0x6F9A57))` |
| `actor.blood` | A figure with a skeleton, a person or a fox: what it does in every step | `g.fox.play("Walk")`, `g.fox.step(at, way)`, `p.actor(g.fox)` |
| `limb.blood` | The parts of a body that can be hit, and which of them a blow meets first, and where along it | `kit.first_limb(arm, was, now, 0.01)` |
| `gun.blood` | A gun: many pellets, a kick that never moves the aim, shells, loading that can be broken off | `g.gun.step(i.pressed(FIRE), i.holds(FIRE)).shot`, `g.gun.pellets(g.seed, look)`, `g.gun.seen(eye, p.between)` |
| `impact.blood` | A hit that is felt: what was hit stands still for a moment, and the picture can shake | `g.hit.lands(0.5)`, `g.hit.step(i)`, `g.hit.between(p)` |
| `worn.blood` | Marks that a thing wears, such as blood on a body whose joints the game sets | `p.add_worn(arm, g.hurt)` |
| `words.blood` | Text, boxes and bars fixed to corners, never to pixels; `width(size, text)` for a box that fits its words | `p.words.text(.TopLeft, 3.0, 3.0, 5.0, white, "Coins 2")` |
| `gaze.blood` | Eyes that hold and jump as living eyes do | `g.gaze.follow(friend.minus(eyes).unit())`, `g.gaze.jump(way)`; a pupil that answers a light: `pupil: kit.pupil(0.3)` on the eyes, `kit.pupil_shines`, `kit.pupil_thread`. Only on a model whose material is named `eyeball`: any other shape turns to metal by it, and on a figure of `p.actor` it does nothing |
| `face.blood` | A face with one side late and a smile that stays, whose skin creases and flushes | `g.face.follow(shapes, flush)`, `g.face.on(thing)` |
| `spring.blood` | Numbers and places that follow a goal with weight, never with a jump | `g.lean.follow(goal, 0.06)` |
| `ground.blood` | Ground that keeps footprints and digging | `g.snow.press(x, z, 0.14, -0.08)`, `g.snow.height(x, z)`, `p.ground(g.snow, thing)` |
| `ice.blood` | Ice that light goes into and that is blue where it is thick, for a cave's wall or a loose block | `"${kit.ICE}$SURFACE"` in `surface`, there `return ice(o, glacier_ice());`; `kit.hollow_at(x, y, 5)`: see "Ice" |
| `liquid.blood` | A surface that ripples and gives way: a basin, a dark wall | `g.pool.push(x, z, 0.1, 1.2)`, `g.pool.step()`, `p.liquid(g.pool, thing)` |
| `scene.blood` | A short scene told in shots, like a film: cuts, lenses, a pulled focus, a camera held by hand, cues on time, and a skip | `g.scene.step(i.pressed(SKIP))`, `p.camera = g.scene.seen(shots, p.camera, p.between)`, `p.cut = g.scene.cut(shots, p.between)` |
| `lessons.blood` | A quick tutorial: each thing done once, in the game itself, with progress, skipping and help for whoever is stuck | `g.lessons.step(done, i.pressed(SKIP))`, `g.lessons.show(mut p.words, "Jump the gap", "Space", "Enter skips")` |
| `lean.blood` | A stick that is pushed only partly: slow walking | `i.axis(LEFT, RIGHT)`, `i.much(GAS)` |
| `hands.blood` | Where the actions lie under two thumbs on a phone, and what somebody plays with, for the words | `.thumb("go", .Main, "Boost")`, `p.words.hands == .Touch` |
| `values.blood` | What a page around the game may set while it runs: sliders, choices, colours | `.number("door_width", 0.6, 1.8, 0.78)` in `about`, `g.door = v.number(DOOR)` in `set_from` |
| `seats.blood` | A game for up to 16 at once, each on a machine of their own, and who sits where | `.seats(4)` in `about`, `all.there(k)`, `g.all[k].step(all.at(k), g.level)` in `step_all`, `i.alone(4)` |
| `sound.blood`, `tone.blood` | What is heard: once, or for as long as a step says it | `s.play(.Hit, kit.How {})`, `s.hold(.Engine, kit.How { pitch: 1.2 })` |
| `color.blood`, `dice.blood` | Colours, chance with a name | `kit.rgb(0xFFC928)`, `kit.dice(seed, "stones")` |
| `effects.blood` | Sparks, smoke, dust, trails | `p.burst(g.seed, "coin", at, age, kit.Burst {})` |
| `smoke.blood` | Smoke that curls and fog that lies, lit by flames | `p.smoke(g.seed, "wick", wick, kit.Smoke { age })`, `p.fog(g.seed, "floor", at, size, kit.Fog {})` |
| `ease.blood` | Curves for a movement, and the short way from one turn to another | `kit.Ease.Out.at(t)`, `a.mix(b, kit.Ease.Smooth.at(t))`, `t0.mix(t1, k)` |
| `crouch.blood` | Crouching, low ceilings, and eyes that go down with the head | `g.crouch.step(mut g.hero, i.pressed(CROUCH), i.holds(CROUCH), g.level)`, `g.crouch.pace(g.hero)`, `g.crouch.eyes(p.between)` |
| `player.blood` | **Somebody one plays through their own eyes: mouse, walking, running, jumping, crouching and the camera in one piece** | `.first_person()` in `about`, `g.me.step(i, g.level)`, `p.camera = g.me.seen(p)` |
| `first_person.blood` | Looking out of the hero's eyes: steps, landing, crouching, low ceilings | `g.eyes.step(g.hero, i.now.look_x, i.now.look_y, g.level)`, `p.camera = g.eyes.seen(p.between, p.calm)`, `g.eyes.ray()` |
| `voices.blood` | A gun that is heard in all its parts, fear with a heartbeat, creatures that are never quite silent | `kit.gun_voice().fires(of.several("crack"), 1.0)`, `g.voice.says(did, g.gun, g.seed, mut s)`, `g.fear.step(0.4, false)`, `kit.restless(38, 85)` |
| `breath.blood` | Running until one is out of breath, and getting it back | `kit.breath(10.0)`, `g.breath.step(wants_to_run)`, `g.breath.share()` |
| `radar.blood` | A map round the player, and where a blow came from | `radar.project(target, true)`, `kit.damage_angle(at, yaw, source)`, `kit.damage_offset(at, yaw, source, radius)` |
| `sense.blood` | Seeing, hearing, and the last place it knew of | `eyes.sees(at, yaw, kit.prey(hero.at), level)`, `noise.reaches(at, level)`, `memory.level()` |
| `cues.blood` | What happens when, counted in steps: once or going round | `kit.cues(120, items)`, `seq.step()`, `seq.progress("pan", p.between)`, `seq.ahead(60)` |
| `door.blood` | Doors on a hinge, moved by a hand, a push or a kick, held shut, locked | `kit.hinge_door(jamb, 0.95, 2.05, 0.05, 0.0)`, `g.door.drag(way)`, `g.door.push(at, 1.5)`, `g.door.hold(1.0)`, `g.door.toggle(feet)`, `g.door.force_open(feet, 6.0, 5.0)`, `g.door.step_among(bodies)`, `g.door.solid()`: see "Doors and drawers" |
| `gate.blood`, `fasten.blood` | A heavy door with two leaves, and the bars, bolts and keys that hold it | `kit.gate(jamb, 2.7, 2.52, 0.14, 0.0, -1.62, [kit.bar(0.9), kit.bolt(0.5)])`, `g.gate.work(0, 1.0)`, `g.gate.haul(1.0)`, `g.gate.struck(fist, 1.0)`, `g.gate.shakes()`: see "A heavy door" |
| `falling.blood` | Dust, frost or rust that a blow shakes off an edge | `p.falls_off(g.seed, "lintel", left, right, age, kit.Falling {})` |
| `rooms.blood` | Sound from room to room, duller with each shut door between | `kit.rooms([hall, yard])`, `g.door.doorway(0.85)`, `g.rooms.hears(eye, how, ways)` |
| `drawer.blood` | Drawers, and what else slides | `kit.pull_drawer(front, way, 5.0)`, `g.desk.drag(way)`, `g.desk.pull(1.0)`, `g.desk.step(bodies)`, `g.desk.solid()` |
| `lock.blood` | A keypad, the dial of a safe, a lockpick | `kit.keypad("0451")`, `kit.dial_lock(40, [8, 32, 4])`, `kit.pin_lock(seed, "cellar door", 0.5, 3)`, `g.pad.step(..)`, `g.pad.draw(mut p.words)` |
| `homing.blood` | Aiming until it locks, and a shot that follows | `g.lock.step(aim, targets, level)`, `kit.missile(at, way, speed, rate, id)`, `shot.step(goal, level, radius)`, `shot.seen_at(p.between)` |
| `jumper.blood` | Small fast creatures that jump onto walls, cars, people and the camera, hold on, and can be hit in the air | `kit.jumper(at)`, `imp.jump(kit.perch(seats, h.which, h.at, h.normal), seats)`, `imp.step(seats, level)`, `imp.lands()`, `imp.hit(push)` |
| `save.blood` | What will be there again at the next visit | `.saves("three-moons", 1)`, `s.count("level", 3)`, `s.count("level", 1, 9) ?? 1` |
| `pack_grid.blood` | A bag with a grid, and things that turn in it | `kit.pack_grid(8, 5)`, `bag.auto_place(kind, 3, 2, 1)`, `bag.at(col, row)`, `bag.move_item(id, col, row, turned)` |
| `status.blood` | Effects that last a while: cold, poison, haste | `g.fx.apply(kit.Effect { tag: COLD, left: 90 })`, `g.fx.strength(COLD)`, `g.fx.step()` |
| `trail.blood` | Footprints and wheel tracks | `kit.trail(64, 720)`, `g.tracks.stamp(at, way, tag, left)`, `g.tracks.marks()`, `g.tracks.seen_by(eyes, at, yaw, level)` |
| `game.blood` | What a game is: the trait `kit.Game` | see below |
| `check.blood` | Stops numbers that are infinite or none at all | nothing to call |

Each file begins with a short example.

## A game
A struct called `Play` that implements `kit.Game`: `about`, `meshes`, `start`, `step`, `draw`, `state`, `numbers`, `auto`. A whole one, with a lift, a turning wheel and a player of its own that wins: [`example/game/game.blood`](example/game/game.blood). `web.blood` beside it holds the exports for the page and the tools ([cli/CONTRACT.md](../cli/CONTRACT.md)); copy it as it is.

- **Move the solids first, then the walker, then the camera.** Keep the order of the list from step to step: the walker remembers by number what it stands on, and goes along with it.
- **`draw` begins with an empty picture every time** and can't change the game.
- **The walker is a ball** of radius 0.4 m that stands on its feet. It goes up and down steps of up to 0.2 m (half its radius) by itself, stands still on slopes of up to 45 degrees, and doesn't feel a ceiling higher than 0.8 m, unless it has a height: see "Jumping and crouching".
- **Ramps and tilted solids:** `kit.ramp(from, to, wide, thick)` is a block whose top goes from one place to the other: lay `from` on the floor and `to` on the edge above. Any solid can be tilted: `kit.block(at, size).turned(kit.turn_about(kit.RIGHT, 0.3))` rises ahead, and `.facing(yaw)` turns that round to where it is to rise. For a part of a ship leave the yaw at 0: `.moved_to(ship.at.plus(ship.turn.apply(there))).turned(ship.turn)`. Rays, `touches`, `bounds`, the walker, the cameras, jumpers and `p.solid` all go by it. A walker keeps its speed seen from above on ramps of up to about 45 degrees, and slides down what is steeper.
- **Nothing is too thin or too fast**: the walker, `kit.slide` and `first_ball` look at the whole way, so they pass through nothing that stands still, and no lift carries anybody through a wall. Only something that moves by itself more than a radius in a step (24 m/s) can jump over a walker that isn't standing on it.
- **The camera needs the solids at once**: `kit.follow(feet, level)`, and `eye.jump_to(feet, level)` after somebody was put elsewhere. So not even the first picture is behind a wall.
- **A number that is infinite or none** (0 / 0) never gets to the graphics card. What had it is left out of the picture, and `orc_problem` says what it was and in which step. A solid or a ray with such a number touches nothing.
- Jump forgiveness: a press counts up to 6 steps after an edge and 7 before landing (`hero.steer.late_steps`, `early_steps`). Letting go early makes a small hop.
- `kit.walls(13.0, 13.0, 2.4, 0.3)` is four walls round a room of that size inside; `kit.room` has the floor too, first in the list.
- **Boxes** up to 3 high are bars and marks and get round ends; dark ones from 5 high are panels, with an edge and depth. Everything else stays as it is.
- **Text has size 4 or more**, 5 for what counts: 4 is 14 pixels in a picture 360 high. Few words, numbers first.
- **Letters of your own**: `.font("NAME.ttf")` in `about`, one .ttf below `assets/`, for all of `p.words`. The kit's stand in for signs that it hasn't. `p.words.width` gives `.None` then, so give your boxes a width by hand. It needs its line in CREDITS.md, and many licences of fonts, the Open Font License too, want their whole text to go along: put it into CREDITS.md, which every published game shows. If its figures aren't equally wide, numbers that count jump. A file that is missing or broken is told by `orc see` and `orc check`, and the words are then in the kit's letters.
- `haze` is how far one sees, in metres; 0 is for ever.
- **Words don't hide what they are about** on a title or at the end: `p.camera = kit.camera_beside(from, to, 50.0, 0.5)` puts what it looks at in the middle of the right half, whatever the window's shape, and the left half is free for a panel. `own.mix(beside, k)` glides there from the game's camera.

## A gun
`let gun = kit.gun(6)` in `start` holds six shots, and its fields say the rest: a shotgun is `gun.pellets = 9`, `gun.spread = 3.0` (degrees from the middle to the edge), `gun.every = 48` (steps between two shots), `gun.ejects = 20` (the pump), `gun.load = 32` with `gun.one_by_one = true`. A rifle that goes on while it is held: `gun.every = 6`, `gun.goes_on = true`, `gun.kick = 0.4`. Several weapons are several of them: call `stop_loading()` on the one that is put away, and go on with `let _ = other.step(false, false)` for it in every step, or its shells stand still in the air.
```blood
// in `step`, after walking and looking; `eye` is the camera without its kick, `level` all that can be hit
g.gun.makes_room(eye, HAND, 0.57, level)      // drawn back and tipped out of the way before a wall; 0.57 m from the grip to the barrel's end
let did = g.gun.step(i.pressed(FIRE), i.holds(FIRE))
if did.shot {
    s.play(.Own(SHOT), kit.How {})
    for way in g.gun.pellets(g.seed, eye.ahead) {
        if kit.ray(eye.at, way).first(level, 40.0) is .Some(hit) { g.struck(hit) }
    }
}
if did.ejected { g.gun.throws(g.seed, port, eye.right(), level) }      // the empty shell: it falls, hops and stays
if did.clicked || i.pressed(LOAD) { let _ = g.gun.load() }

// in `draw`
let grip = g.gun.grip(eye, HAND, p.between)    // HAND: kit.Vec3 { x: 0.15, y: -0.18, z: -0.46 }: where one's own hands hold it, thrown back by a shot, down while loading
p.add(kit.Thing { shape: .Model(0), at: grip.at, turn: grip.turn })
p.flash(g.gun, grip.put(kit.vec3(0.0, 0.02, -0.57)), eye.ahead, p.between)
p.shells(g.gun, kit.Thing { shape: .Cylinder, at: kit.Vec3 {}, size: kit.vec3(0.024, 0.065, 0.024), color: kit.rgb(0xB03A2E) }, p.between)
p.camera = g.gun.seen(eye, p.between)
```
- **At once.** The shot falls in the step of the press, and its flash and kick are in the first picture after it, on slow screens too. A press up to `gun.early` steps before the gun is ready still counts.
- **The first pellet goes exactly where one looks,** the others lie evenly round it. The kick only leans the picture over and widens it for a moment, about its middle: whatever stands in the middle stays there, and no rule knows of it. Give the rules and `grip` the camera without it.
- **Which limb:** `kit.first_limb(limbs, eye.at, end, 0.0)` for each pellet, with `end` where it met a wall or its reach ends; with a figure's own joints `g.bones.first(g.fox, eye.at, end, 0.0)`.
- **Loading** gives what went in by then, and a shot, `g.gun.stop_loading()` or an empty pocket (`gun.spare`) ends it. An empty gun can't fire until something is in.
- **The short stop on a hit** is `kit.Impact`: `g.hit.lands(0.3)` in the step of the hit is three steps, 1.0 is six. Through somebody's eyes only the world waits, for a view that sticks feels broken: `if g.hit.step(i).is_some() { move the ones that were hit }`, and draw them with `g.hit.between(p)`. Seen from outside everything waits: `let .Some(i) = g.hit.step(i) else { return }` first in `step`, which keeps what is pressed meanwhile, and `p.camera = g.hit.seen(eye, mut p)` in `draw`, which shakes, too.
- Not in it: smoke from the barrel, bullets that take time to fly (`first_ball` does those), and shadows from the flash. A shell sees only the floor where it lands and the wall in its way.

A whole one: [The Grey Range](https://github.com/dnh33/bloodwick/blob/main/docs/examples/grey-range.blood).

## Two players

Say in `fn pairs` that the game becomes one for two, read the second player's presses in `step` as `i.other` (`i.turned()` is the input with the two changed over, so rules for one serve both), and give in `fn seen_by` the game as the second player has it: then `draw`, `numbers` and `auto` need to know only one player. `s.theirs(1, at)` before a player's own sounds, and `s.theirs(0, ..)` after them, lets the friend hear them from where that player stands, and `inner: true` in a `kit.How` keeps a sound to whoever it belongs to. In `step` nothing may ask who looks. The page needs a connection between the two: see "Two players" in `cli/CONTRACT.md`. A game that leaves `pairs` and `seen_by` away is for one, and pays nothing.

## Many players

Up to 16 in one game, each on a seat, 0 to 15. A seat has somebody on it or not, and that may change in any step: then the game plays there by itself, or leaves the seat empty.

```
kit.about("The Yard").first_person().seats(4)                                       // so many at most
// in `impl kit.Game for Play`, whose `all` has a kit.Player for each seat
fn seats(mut g: Self, many: u32) { g.all = players(many) }                          // so many it is this time; once, before the first step
fn step(mut g: Self, i: kit.Input, mut s: kit.Sound) { g.step_all(i.alone(4), mut s) }   // one alone, with three that go by themselves
fn step_all(mut g: Self, all: kit.Seats, mut s: kit.Sound) {
    for k in 0..all.many() {
        let i = if all.there(k) { all.at(k) } else { g.by_itself(k) }               // an Input like any other: i.pressed(STRIKE)
        s.theirs(k + 1, g.all[k.to_u64()].hero.at)                                  // whose sounds these are: the others hear them from there
        g.all[k.to_u64()].step(i, g.level)
    }
}
fn seen_by(g: Self, seat: u32) -> Option<Self> { .Some(Play { all: g.all.clone(), mine: seat }) }
```

- **Who goes by itself needs `before` too**: `kit.Input { now, before: what that seat held in the last step, step }`. Without it a held key counts as pressed anew in every step. A player's own `there` and `at` have it already; Grey Four keeps it as `held`.
- **In `step_all` nothing may ask who looks.** `mine` is only for `draw`, `numbers` and `auto`. Otherwise the machines go apart.
- **Somebody is first in every loop.** So that no seat is better than another, find out what all want, move all, and only then let all blows of that step land.
- `numbers` should tell all that counts, for every seat: that is what the machines compare.
- **So that somebody can come later without a wait**, the game gives itself as bytes. Write `@derive(bind.Pack)` before `Play` and before each struct and enum of yours in it, and two lines; what the kit has for a game to keep can do it already. The game must be whole in it: what isn't in `Play` isn't there for whoever comes. Lists are `Vec`, for `[f32; 4]` can't be packed, and what never changes, such as a level, is better a function than a field: a megabyte is the most. Without this whoever comes later plays all from the beginning, unseen: a second or more for ten minutes, instead of a tenth.

```
fn whole(g: Self) -> Vec<u8> { kit.packed(g) }
fn from_whole(bytes: [u8]) -> Option<Self> { kit.unpacked<Play>(bytes) }
```

- **To try it:** `orc open --together`, and open the address in several windows. Each has a seat, and one that closes leaves its seat to the game. Over the internet friends play by "Play with friends" in the settings: one hosts in the browser and nobody needs a server. How a page of your own joins stands in `cli/CONTRACT.md` of the engine, "Many players".
- `all.told()` is what the house around the game says in a step, such as `lift 3`: from the program that runs the game for all, never from a player.
- A whole one, with a pipe for each: [Grey Four](https://github.com/dnh33/bloodwick/blob/main/docs/examples/grey-four.blood).

## Values that a page sets

For a configurator, a shop or a page with sliders: name in `about` what may be set, `.number(name, low, high, first)`, `.whole`, `.choice(name, words, first)`, `.flag(name, first)`, `.color(name, first)`, and take them over in `fn set_from(mut g: Self, v: kit.Values)`. It comes right after `start`, after every step, and at once when one changes. They are numbered in the order in which they stand, as actions are.

- **Compare before you do something large:** `set_from` comes after every step. `if wide != g.wide { .. }`.
- **Shapes that change size** are blocks, cylinders and planes of the picture, which take any size in `draw`, or shapes of your own made once and stretched with `size`. `meshes` is asked once, at the start.
- `.listens_to("https://www.example.com")` names a site that may set them when it shows the game in a frame; the game's own site always may, all others never.
- A play sets them, too: `set door_width 0.9`.

A whole small one with its web page: [Made to Measure](https://github.com/dnh33/bloodwick/blob/main/docs/examples/made-to-measure.blood). In a page of your own `<orc-scene src="game/">` shows the game and `scene.set({ .. })` sets them, with the `embed.js` that `orc publish` puts beside it. What is let in, and how it goes without that, stands in `cli/CONTRACT.md` of the engine, "Values".

## Places got ready ahead

A card makes a drawing program the first time a picture needs it, and the picture stands still meanwhile, for seconds with a large one. So what a later place needs is best made behind the loading page. Name the place, `.place("cellar")` in `about`, and draw it in `fn draw_place(g: Self, name: str, mut p: kit.Picture)` of the `impl kit.Game`: the lamps, air, floor, frost and things that one meets there, seen from where one comes in. It is drawn unseen, once the game stands and before its first step; `g` is the game as it starts.

`orc see --late` with `--at` at the moments you come into places says how many programs were still made, and fails unless there are none. On the page `window.orcLate` lists them. The programs for glass and for a room's mirror come by themselves: behind the loading page if the first picture or a place shows some, and otherwise soon after it, one after the other, while the game goes on (in Safari and Firefox, which would stand still for it, behind the loading page after all). So name a place with glass or a room that one can reach in the first 20 seconds: `orc see --late` counts what is needed before that. Models and pictures of every place are still read at the start, unless they are marked `.later` (next).

## Parts that come while one plays

Everything in `about` is fetched before the first picture. In a large game most of that belongs to places that nobody sees for minutes. Name those parts with the files of their models and sounds, and the game begins without them:

    .model("hall.glb").model("bell.glb").model("altar.glb").sound_file("toll", "toll.wav")
    .later("chapel", ["bell.glb", "altar.glb", "toll.wav"])      // in the order in which the parts are wanted
    .later("crypt", ["tomb.glb"])

and say in `draw` where the player is, from the game's own state:

    if g.at_the_gate() { p.near_place("chapel") }      // some seconds ahead: now it comes before the other parts
    if g.in_the_chapel() { p.here("chapel") }          // nobody shall see it with holes

- **What the first picture or a loaded save needs is waited for behind the loading page:** the things in `p.things`, also those behind the camera, and the parts that `p.here` names. So whoever loads a save begins with the first visit's files, then the place they stand in, and the rest comes while they play. Whoever adds the whole world to every picture waits for the whole world.
- The others come quietly, read and unpacked beside the game: what `p.here` names first, then what the picture shows and lacks, then `p.near_place`, then the rest in the order of `.later`. 10 MB take 3 seconds on a line of 25 megabits, so say it early. Taking one in costs the picture a moment, by its size: a model of 21 MB with 250,000 corners held one picture for 50 to 60 ms in a browser without a graphics card, and 18 ms of that were the game's own. Several files of 5 MB are better than one of 20.
- **`p.here` stops the picture only if the part isn't here whole.** It stands still then, no step of the rules is made, and after a second the page says "One moment". Taps and turns meanwhile are dropped. A part of which nothing arrives for 20 seconds is given up, the page notes it, and the game goes on without. Its files are still asked for some minutes longer, and their things show when they come.
- **Without `p.here` a model that isn't here whole, with its pictures, isn't drawn, and it still blocks and hurts.** A creature that nobody sees and that kills is the worst that can come of it.
- **Games that several play together wait for nobody:** there `p.here` only fetches the part first, and its things are missing until it is here. Keep what matters there out of `.later`, or name it well ahead.
- The rules never hear of what is here, so plays, saves and numbers stay the same, and so do the numbers of models and sounds. Never let a rule ask for it.
- A sound that isn't here is silent. One that comes more than a quarter of a second late isn't played any more, a loop begins when it is here. A line of a scene keeps its written words and its length, because they come from the rules. `.preload` beats `.later`. A file without a part is fetched as before: models at the start, sounds right after it.
- If a `.place` has the same name as a part, the later models that `draw_place` shows belong to it as well. `near_place` and `here` also take the name of a place alone.
- `orc check`, `orc play` and `orc see` have everything from the start. **`orc see PLAY --late` finds what a player would notice:** it lets the parts come as on a line of 25 megabits a second (`--line 10` for a slower one) and fails for each thing that was left out and each part that the picture stood still for, with the moment. On the page `window.orcLacks` and `window.orcStood` tell the same.
- A file that isn't there or can't be read stops no player, but `orc check` and `orc play` fail for it.
- `orc publish` says how much a visitor waits for, and how much comes later. Figures can't be in a part yet, and a model with hair or glass that one sees in the first 20 seconds doesn't belong in one: the drawing programs for it are made in that time.

## Small pictures: a second camera

A monitor, a watch post, a window on another room. `about` says how many pictures there are and how large, `draw` says which one is drawn anew and from where, and a thing shows one:

```
kit.about("Watch").views(6, 320, 240)
// in `draw`:
p.look_through(g.shown, kit.camera(kit.vec3(4.5, 2.4, 2.4), kit.vec3(2.4, 0.5, -0.2), 55.0))
p.add(kit.Thing { shape: .Box, at: glass, size: kit.vec3(0.96, 0.72, 0.02), screen: .Some(g.shown) })
```

One is drawn a picture, the others keep what they showed; before the first time it is black. It shows the same world more simply: as on the low level, without bloom, mirrors, polish, haze, air, signs, the sea, frost or other screens. On the low level and phones it is half as large. Smoke keeps the main camera's order, so a camera that looks the other way may show far puffs over near ones. It costs a picture more of the things that camera sees, so ask only while somebody can see the screen. The main picture is the same with and without it.

- **One camera only:** `only: .Views` on a thing and only the small pictures have it (what shows on the monitor and nowhere else), `.Main` and they don't. The shadow pictures are the main one's: what is `.Views` throws no shadow and gives no light, and the shadow of what is `.Main` still falls in a view.
- **A lamp at the lens, night:** `p.through = .Some(kit.Through { view: 0, camera, lamp: 1.0, night: true })`. `night` is grey with the dark lifted.
- **Snow, lines, a dead channel:** give the screen thing a surface of the game's own (`own`). There `o.screen` is the light of its picture, black on a thing without one, and `o.glow` begins as that: `out.glow = o.screen * (0.8 + 0.2 * sin(o.within.y * 900.0 + o.time * 20.0));`. Mix in noise of your own where a channel opens.

## Saves
What is to be there again at the next visit: how far somebody got, a best time, what was opened. Three things, and the page does the rest:

```blood
kit.about("Three Moons").saves("three-moons", 1)      // a name for the save that stays when the game is renamed, and the version of its values

// in `impl kit.Game for Play`
fn save(g: Self, mut s: kit.Save) {
    s.count("level", g.level.to_i64())
    s.number("best", g.best)
    for i in 0..g.gates.len() { s.flag("gate.$i", g.gates[i]) }
}
fn load(mut g: Self, s: kit.Saved) -> bool {          // once, after `start`, before the first step
    g.level = (s.count("level", 1, 9) ?? 1).to_u32()  // the smallest and the largest that the game can bear
    g.best = s.number("best", 0.0, 9999.0) ?? 0.0
    for i in 0..g.gates.len() { g.gates[i] = s.flag("gate.$i") ?? false }
    true                                              // false: of no use, begin as if there were none
}
```

One best score is one line in each of the three. Also `counts("times", g.times)`, whole numbers in a row, read with how many there may be and their limits, `s.counts("times", 12, 0, 99999)`, all of them or `.None`; `text("name", "Grom")`, read with the most letters it may have, and `place("hero", g.at)`, read with how far from 0 it may be. A number comes back to the bit. A whole one, with checkpoints and a best time: [Five Lanterns](https://github.com/dnh33/bloodwick/blob/main/docs/examples/five-lanterns.blood).

- **Never trust a save.** It lies in the player's browser and may be old or written by somebody else. A value that is missing, isn't a number or lies outside your limits is `.None`, so say with `??` what then. Choose limits that the game can really bear: whoever is at a place inside a wall, or has a level that isn't there, can't play.
- **`save` is asked about once a second.** What it says then is what is kept. For checkpoints keep the values of the last checkpoint in the game, and write those.
- **What changes together is written together:** a chest that is open, and what was in it.
- **After a restart write the new beginning,** or a reload brings the old game back: a save without any value never wipes out an older one. And `g = Play.start(..)` forgets the best time too, so carry over what is to last.
- **Keep what was decided, not what it can be told from:** `won`, and not "the last enemy is dead".
- A new value needs no new version. Raise it when a value means something else, and look at `s.version()` in `load`. A save from a newer version than the game's is refused.
- `orc play` tries it: a play fails when the game doesn't take its own save, or stops on a damaged one. `LOOK` means that the game writes something else once it has read its save: look at what `load` leaves out. No player's save is read or changed.
- Written plays and all of `orc` begin without a save. `?seed=1` behind the game's address begins without one too, and leaves it as it is. For a unit test: `let text = r.save()` of one `kit.run<Play>(1, 1)`, and `r.load(std.bytes.of_str(text))` of another.
- Each player's browser has its own, and nothing is sent anywhere. The page keeps two copies by turns, so a writing that breaks costs nothing. When the game is played in two tabs, the one that was played last goes on, and the other stops and offers to go on from there.
- **Progress as a link:** `.saves("three-moons", 1).save_link()` gives the settings a button that copies all of the save as one link, for another device, as a copy, or to show somebody. Whoever opens it looks at it or takes it over, and their own progress stays beside it, also when they take over a second link. While two play, a link waits until they have ended. The game has to be on a web page: opened as a file it gives none. No server sees it. Keep the save short (a few hundred letters fit into any chat, 30,000 signs are the most), and nothing in it that isn't for others. A stranger can write such a link by hand, so the limits in `load` matter twice.
- A game for two is never kept. The player's own save waits meanwhile and is there again after it.
- A save that stops the game in its first ten seconds, twice in a row, is put aside. It comes back when the game fails without it too. That isn't done while a file is missing or the graphics card reports a fault, because then it may not be the save: so publish a game with all its files.
- A save that makes the game hang is found only if it does so while it is read, in the first picture or in the first step. One that hangs it later stays: so check in `load` whatever a loop in `step` counts on.

## Keys, gamepads and settings
`.action("jump", ["Space"])` is all a game needs. A gamepad works by itself: W A S D are the left stick and the D-pad, Space is A, E is X, the left mouse button is the right trigger, and the right stick looks around. A game that wants it another way names the buttons beside the keys, and then for every action that is to have one: `.action("jump", ["Space", "PadB"])`. The names stand in `cli/CONTRACT.md` of the engine, "Actions".

- **Walk by `i.axis`,** not by `i.holds`: `kit.wish(i.axis(LEFT, RIGHT), i.axis(BACK, AHEAD), yaw)`. Then a stick that is pushed halfway walks slowly, by itself. `i.much(GAS)` is the same for one action, 0 to 1. In a play: `hold ahead 2s lean 0.4`. In a game for two a stick is as good as a key, no more.
- **Never write a key into a text.** F1, or Back on a pad, opens the settings, and there the player changes every key. `p.words.text(.., "Press {key jump}")` says what it is now, of the keyboard or of the pad, whichever was used last, and `{key settings}` what opens the settings. It works in all words on the screen, not in signs in the world, and `p.words.width` doesn't know how wide it comes out.
- Give actions names that a player understands: `use_lamp` is shown as "Use lamp". One without any key is for the game's own page: it gets no button and isn't shown.
- **From your own menu:** the game says in one step that it wants the settings, the page opens them, and the game stands still until they are closed.

```blood
fn step(mut g: Self, i: kit.Input, mut s: kit.Sound) {
    g.options = g.in_menu && g.chosen == OPTIONS && i.pressed(ENTER)      // `options: bool` in the struct
    ..
}
fn opens_settings(g: Self) -> bool { g.options }
```

A game with a page of its own opens them from there, or draws its own: `settings.open()` and `keys` in `live` (`cli/CONTRACT.md`, "A page of the game's own").

**Larger words, a dark ground behind them, less motion** stand in the same settings, on a phone behind the pause sign. The first two need nothing from the game: leave some room beside and above the words, for a text only grows where there is room. Less motion begins as the player's system has it. `kit.Impact` then stops without shaking. For the rest ask in `draw`, never in `step`, which can't know it:

```blood
if !p.calm { p.camera = g.gun.seen(p.camera, p.between) }      // what shakes, sways or jerks; keep what one needs to play
```

A `kit.Scene` has a `calm` of its own, in which no shot moves. Join the two in `draw`, before `seen` and `focused`: `let film = kit.Scene { calm: g.film.calm || p.calm, ..g.film }`.

## Through somebody's own eyes

**Take `kit.Player` for every game that is seen out of the hero's eyes.** It is all the parts below put together the right way: the mouse, walking with a start and a stop, running, jumping, crouching, low ceilings, steps and the camera. Written anew in each game this goes wrong in the same places, above all with a view that is upside down.

```blood
const USE: u32 = kit.OWN                                                // your own actions come after its seven

me: kit.Player                                                          // in the struct
me: kit.player(kit.vec3(0.0, 0.0, 3.0), 0.0, level)                     // in `start`: where, which way (0 is -z), what is solid
kit.about("The Cellar").first_person().action("use", ["KeyE"])          // in `about`, before any action of your own
```
```blood
g.me.step(i, g.level)                                                   // every step, after the solids have moved
if g.me.eyes.stepped { s.play(.Step, kit.How { loud: 0.2 }) }           // a foot came down: his sound and his head are one
if i.pressed(USE) { if g.me.eyes.ray().first(g.level, 2.0) is .Some(hit) { g.touch(hit.which) } }

p.camera = g.me.seen(p)                                                 // in `draw`
p.add(g.me.hand(p, kit.Thing { shape: .Model(0), at: kit.vec3(0.25, -0.2, -0.45), casts: false }))      // held before the eyes
g.me.numbers(mut n)                                                     // in `numbers`: me.x, me.y, me.z, me.eyes, me.speed, me.yaw, me.tilt, me.down
```

- **Mouse up looks up, and at once.** `p.turned` is what the mouse did after the last step, and `seen` shows it in the very next picture, without smoothing. Never put a minus before `look_y`: whoever wants it upside down, slower or faster sets that in the page's settings (F1), each for mouse, gamepad and finger.
- **Keys:** W A S D, Shift runs, Space jumps, C crouches. A gamepad and a phone get theirs from that. What your game doesn't have: `g.me.acts.jump = .None`; so for `run` and `crouch`. The key stays in `about`, then without use.
- **Speed:** `walks` 1.7 m/s, `runs` 2.9, `backwards` and `sideways` as parts of it, `starts` and `stops` in seconds. An arcade game takes 4 to 6 m/s. The jump is 0.5 m high (`hero.steer.jump_high`), the eyes are 1.63 m above the floor, crouching 0.93 m.
- **Leaning:** `.first_person().leans()` in `about` and `kit.player(at, 0.0, level).leans()` in `start`. Q leans to the left and E to the right: 38 cm, a little lower and tipped over, slower on foot, never into a wall, and not while running or in the air. `eyes.ray()` begins at the leaned eyes, so one shoots and is seen from there. Your own actions begin at `kit.OWN + 2` then, and what one uses things with goes on F.
- **Held or pressed once:** the player chooses it in the settings, for crouching, running and leaning each. Nothing to do in `game/`, and leave `crouch.toggles` off: both together get into each other's way.
- `g.me.waits = true` while a menu, a film or a lock has the player: he neither walks nor looks, comes to a stand, and still falls. After it, the view goes on from where it was.
- **Somewhere else at once:** `g.me.put(at, yaw, g.level)`. The parts themselves are `g.me.hero`, `g.me.crouch` and `g.me.eyes`, with all that stands below.
- **`orc check` measures the controls** in the running game, whoever wrote them: whether mouse up looks up and right looks right, whether each key goes where one looks, and whether whoever lets go stands. It needs a kept play in which the state is `Playing`. Keys that don't go by the view, as a tank's, are left alone, and what couldn't be told stands under "Not checked".

A small whole game to begin from: `orc new my-game --from walk`.

## Jumping and crouching
The parts by themselves, for a hero seen from outside, or one that walks in a way of its own. `kit.Player` above does all of this.

Players expect Space to jump and C to crouch, in every game where somebody walks:

```blood
.action("jump", ["Space"]).action("crouch", ["KeyC"])              // in `about`. A gamepad has A and B for them, a phone two buttons
```
```blood
g.crouch.step(mut g.hero, i.pressed(CROUCH), i.holds(CROUCH), g.level)          // every step, before the hero. `crouch: kit.crouch()` in `start`
let want = kit.wish(i.axis(LEFT, RIGHT), i.axis(BACK, AHEAD), g.yaw)
g.hero.step(want.times(g.crouch.pace(g.hero)), i.pressed(JUMP), i.holds(JUMP), g.level)
```

- `kit.Crouch` gives the hero a height: 1.75 m standing, 1.05 m crouching (`tall`, `low`). So it bumps its head in a jump, a low ceiling or a beam stops it, and it goes on below that when it crouches. Without `kit.Crouch` a walker stays the ball that it was. Look through the level once when you switch it on: doors need 1.8 m now.
- **Nobody stands up into a ceiling.** Who lets go of the key below something low stays down until there is room; `g.crouch.kept` is true meanwhile, for a word to the player.
- Eyes of your own stand at `g.hero.at.y + g.crouch.eyes(p.between)`. They go down with the head and are never in a ceiling.
- **Ready eyes:** `kit.FirstPerson` is the camera for all of this. It goes down with whoever crouches, dips after a fall (`landed` says how fast it was, `stepped` that a foot came down, for the sounds), glides up steps instead of jerking, and moves a little with the walking, which `p.calm` leaves out. `g.eyes.ray()` is what one aims at, without any of that. `g.eyes.hand(..)` holds a thing before the eyes. In `start`: `kit.first_person(hero, level)`.
- A whole one, with a pit, a duct, steps and a ledge: [The Low Way](https://github.com/dnh33/bloodwick/blob/main/docs/examples/low-way.blood).
- **Somebody put elsewhere**, as after a fall: a new `kit.walker(place)`, or set `hero.at` and `hero.tall = 0.0`. Then `g.crouch.step(..)` as always, which gives him the right height there at once, low under something low, and after it `g.eyes.jump_to(g.hero, g.level)`.
- One press goes down and the next up again for whoever chooses that in the page's settings, if the action is called `crouch`. `g.crouch.toggles = true` does it for everybody: only for a game whose own page has no such settings.
- **Not Ctrl.** A browser closes the page for Ctrl and W, which is crouching and going ahead, and no page can stop that. Leave Space to the jump, and give talking, using and shooting other keys.
- Up onto a ledge goes whoever jumps high enough, 1.3 m (`hero.steer.jump_high`). Nobody pulls himself up by the hands.

## On a phone
Every game can be played by touch, on a phone held sideways, without a line for it. Actions on W A S D or the arrows are a stick under the left thumb, the one on `Mouse0`, `Space` or `Enter` is the large button under the right one, the others are smaller buttons beside it, `restart` lies behind the pause sign, and a tap on the title begins. Three things are left to the game:

- **The words.** `p.words.hands` is `.Touch` on a phone, `.Pad` once a gamepad was used, else `.Keys`: `if p.words.hands == .Touch { "Tap to begin" } else { "Space to begin" }`. Ask for it in `draw` alone. No rule can see it, so the same presses still give the same game.
- **A better place or word** than the page's guess, in `about`: `.thumb("go", .Main, "Boost")`, `.thumb("map", .Menu, "")`, `.thumb("cheat", .Nowhere, "")`. An empty text means the action's name. Six letters fit well.
- **Room.** Corners move inwards past the thumbs by themselves. A wide box at the lower edge doesn't: keep it below 110 wide, or higher up.

Look at it with `orc see --phone`. How the page guesses in full stands in `cli/CONTRACT.md` of the engine, "Touch"; there is also how a game with a page of its own keeps, replaces or refuses the controls.

## A map, and where a blow came from

`rotate: false` keeps north at the top, `round: false` makes the map square. What `project` gives counts right and down, in the hundredths of `p.words`; from `.TopRight` the first number counts left. Beyond the range `clamped` is set, also when you pass `false` and it isn't held at the edge.

```blood
let radar = kit.Radar { origin: at, yaw, range: 50.0, radius: 10.0 }
let b = radar.project(goal, true)
if b.valid { p.words.box(.TopRight, 13.5 - b.dx, 13.5 + b.dy, 1.0, 1.0, 0.5, ink) }
let (x, y) = kit.damage_offset(at, yaw, attacker, 15.0)
p.words.box(.Middle, x, y, 2.0, 2.0, 1.0, ink)
```

`kit.damage_angle` is the same direction in radians, positive to the right of ahead.

## Seeing and hearing

`kit.Eyes` looks for somebody within a view and not through walls, a `kit.Noise` is heard half as far behind a wall, and a `kit.Memory`, begun with `kit.memory()`, grows surer while it sees and forgets with time. For sight in the dark ask in `step` how much light there is, with the lamps that still burn. Only lamps with `casts: true` are stopped by walls, and one with an `aim` lights only its cone. Give the night a little `ambient` if somebody should still be seen from near.

```blood
let light = kit.lit_at(hero.at.plus(kit.UP), 0.15, lamps, level)
let seen = eyes.sees(at, yaw, kit.Prey { at: hero.at, seen_scale: light }, level)
g.memory.step(if seen { .Some(hero.at) } else { .None })
if (kit.Noise { at: stone, loud: 8.0 }).reaches(at, level) { g.memory.told(stone, .Sound) }
```

`seen_scale` is taken times both distances of the eyes. It is 1 by itself, 2 at most, and 0 hides completely.

## A shot that follows

Keep a `kit.LockOn {}` in the game, and the targets in the same order from step to step. It stays on a target for as long as that is in view, though another may stand nearer the middle. A new one starts the time anew, and with none in view it runs back, twice as fast as it came. In `step`:

```blood
let locked = g.lock.step(aim, targets, level)          // aim: a kit.ray
if fire && locked is .Some(id) { g.shots.push(kit.missile(muzzle, aim.way, 24.0, 2.0, id)) }
for shot in mut g.shots {
    let goal: Option<kit.Vec3> = if shot.target < targets.len() { .Some(targets[shot.target]) } else { .None }
    if shot.step(goal, level, 0.1) is .Some(hit) { g.blast = .Some(hit.at) }
    // only what is solid stops it: whether it got its target is yours to ask
    if goal is .Some(place) && shot.meets(place, 0.6) { g.blast = .Some(place) ; shot.active = false }
}
```

With `.None` it flies straight on. Take out shots that are no longer `active`. In `draw`: `seen_at`, `seen_turn` and `p.trail(shot.trail, 0.1, ink, 1.0)`.

## Locks

`kit.keypad`, `kit.dial_lock` and `kit.pin_lock` are a keypad, the dial of a safe and a lockpick. They need no actions beyond the directions, use and back. Step one and draw it only while it is open.

```blood
if i.pressed(BACK) && g.pad.entered.is_empty() { g.pad_open = false }          // back takes a digit away, and then closes it
let outcome = g.pad.step(i.pressed(LEFT), i.pressed(RIGHT), i.pressed(UP), i.pressed(DOWN), i.pressed(USE), i.pressed(BACK), i.now)
match outcome {
    .Opened => { g.pad_open = false ; s.play(.Win, kit.How {}) }
    .Wrong => s.play(.Hit, kit.How { pitch: 0.6 })
    _ => {}
}
// the dial of a safe, `kit.dial_lock(40, [8, 32, 4])`: right to 8, left to 32, right to 4, with use at each
let outcome = g.dial.step(i.axis(LEFT, RIGHT), i.pressed(USE))
// a lockpick, `kit.pin_lock(seed, "cellar door", 0.5, 3)`: steer the pick, then hold use
let outcome = g.pin.step(i.axis(LEFT, RIGHT), i.holds(USE))
// in `draw`:
if g.pad_open { g.pad.draw(mut p.words) }
```

- **Mouse and finger** need `.mouse(.Point).even()` in `about()` and a window that isn't higher than wide. For the keypad it is enough to put `"Mouse0"` among the keys of `USE`. A game that looks with the mouse has no arrow: there all three go by keys, and by the thumbs' stick and button on a phone. `reset()` begins one anew. For the lockpick that brings back every broken pick, so a game that only closes the panel leaves it out.
- The dial and the lockpick know no pointer. Give `Mouse0` an action of its own, `CLICK`, and make a direction and a press out of it. The keypad then takes `i.pressed(USE) || i.pressed(CLICK)`:

```blood
// the dial: hold beside the number to turn that way, tap the number to take it
let on_number = kit.over(i.now, 0.0, -0.5, 14.0, 12.0)
let turn = if i.holds(CLICK) && !on_number { if i.now.point_x < 0.0 { -1.0f32 } else { 1.0 } } else { i.axis(LEFT, RIGHT) }
let outcome = g.dial.step(turn, i.pressed(USE) || (i.pressed(CLICK) && on_number))
// the lockpick: drag along its track, hold below it to turn the lock
let on_track = kit.over(i.now, 0.0, -5.5, 46.0, 12.0)
let steer = if i.holds(CLICK) && on_track { (i.now.point_x / 0.33 - g.pin.pick) * 20.0 } else { i.axis(LEFT, RIGHT) }
let outcome = g.pin.step(steer, i.holds(USE) || (i.holds(CLICK) && !on_track))
```

- What counts is the last turn, and it has to be the right way: whoever turned past a number goes back a little before it and on to it again, or round once more. A slower dial, `i.axis(LEFT, RIGHT) * 0.5`, is easier to stop.
- `dial.closeness` says how far the next number is, for a click or a tremble that lets a player feel it. The drawing shows neither that nor where the lockpick would open the lock. `pin.picks_left` is 0 when all are broken.
- Only digits count in a code: "O451" with a letter is 451. A code without digits and a dial without numbers open at the first try.
- **Boxes of your own:** `kit.over(i.now, x, y, w, h)` says whether the arrow or the finger is on a box that stands at `.Middle` with the same numbers, `kit.over_at` does it for `.Top` and `.Bottom`, too. Both need `.even()`.

## Doors and drawers
A door that a hand moves can be opened by a finger's breadth to look through, slammed in somebody's face, and held shut against him:

```blood
// in `start`: the bottom of the jamb with the hinges, wide, high, thick, and how the shut door is turned. At 0 it runs along +x
door: kit.hinge_door(kit.vec3(-0.5, 0.0, 0.0), 0.95, 2.05, 0.05, 0.0).framed(-1.9)

// every step: what is done to it, then the door, then who walks
if holding { g.door.drag(i.now.hand(g.me.eyes.yaw)) }     // the look moves the hand: mouse up pushes, mouse down pulls
g.door.step_among([g.me.hero.body()])     // who may stand in its way
g.level[DOOR] = g.door.solid()     // for walking, seeing and rays
// in `draw`
p.solid(g.door.seen_at(p.between), wood)
```

- **`framed(-1.9)`** gives it a frame to fall shut in, and lets it open so far to one side, radians: to the left above 0, to the right below, seen from above. Without it the door swings through, as a saloon's does.
- **`drag`** wants how far the hand goes in this step, in the world, whether it comes from the look (`i.now.hand(yaw)`), from the keys or from walking on with the handle in the hand. Say it in every step in which somebody holds the door, also with `kit.Vec3 {}`: then the hand holds it still. Let go in a swing it swings on, let go at rest it stays. While the look moves the door, the eyes should not turn: give the player an input without it, `kit.Input { now: kit.Moves { look_x: 0.0, look_y: 0.0, ..i.now }, ..i }`, and take the camera from `g.me.eyes.seen(p.between, p.calm)`.
- **Strength 1 is a grown person who leans on it at the latch.** `push(from, 1.0)` presses it away from where he stands, below 0 he pulls; near the hinge it does little, and all who push add up. A hand on the latch has 1.5 against somebody who pushes or holds, also against the own shoulder: whoever leans on it as well moves the hand along. And `hold(2.0)` is a chair under the handle for this step.
- **It pushes nobody.** It stops at whoever is in `step_among`, and `met` says at whom. What `toggle` moves goes on when the way is free, a kicked or flung door has lost its swing. Leave out the wall it hangs in and the floor, or it never moves.
- **By a key:** `toggle(feet)` opens it away from whoever stands there and shuts it again. `force_open(feet, 6.0, 5.0)` is a kick with a speed and what it does to a lock.
- **Locks:** `locked: true` holds it shut until `unlock()`, or until kicks have used up `lock_hp`; without `lock_hp` no kick helps. Locked while it stands open it still moves, and is locked once it is shut. `breached` says that it was kicked in. `rattled` is true once each time somebody begins to pull at it.
- **For the sounds,** which the game chooses: `speed()` is how fast the edge goes, metres a second, for a creak; `hard` how fast it was when the frame, a stop or somebody stopped it, once for each time, `slammed` that this was loud, `went_shut` that the latch fell in.
- **A drawer** has the same `drag`, `step`, `met`, `hard`, `went_shut` and `solid`. `pull(1.0)` opens it all the way by itself, `pull(-1.0)` shuts it, `drop()` leaves it where it is. A locked one opens no further. A heavy one is slow to start. A walker's `body()` is a ball 0.8 m high: for a drawer higher up give a `kit.cylinder` as high as he is.
- **In a save:** `g.door.save(mut s, "cellar")`, and `g.door.load(s, "cellar")` in the game's `load`; the same for a drawer.
- **On a map of ways** a door is one of the solids. A door that creatures can open stays out of it: `g.ways.remove_solid(DOOR)`. Locked or standing open it is in it: `g.ways.replace_solid(DOOR, g.door.solid())`, `shut_solid()` for where it is when shut. Tell the map when something has changed, not in each step of a swing.

A whole one, with somebody behind it: [The Door](https://github.com/dnh33/bloodwick/blob/main/docs/examples/door.blood).

## A heavy door
Two leaves, and whatever holds them. Nothing opens before all of it is off, each by hand and each taking its time:

```blood
// in `start`: the left jamb's bottom, the whole opening, high, thick, its turn, how far the leaves open (as `framed`), and what holds it
gate: kit.gate(kit.vec3(-1.35, 0.0, 0.0), 2.7, 2.52, 0.14, 0.0, -1.62, [kit.bar(0.9), kit.bolt(0.5), kit.bolt(1.4)])

// every step
if on_bar { g.gate.work(0, 1.0) }     // 2.0 is twice as fast: for whoever moves the mouse along
if pulls { g.gate.haul(1.0) }         // both leaves by their handles, about 3 seconds
g.gate.step_among([g.me.hero.body()])
g.level[LEFT] = g.gate.left.solid()
g.level[RIGHT] = g.gate.right.solid()
```

- **`kit.bar(0.9)`** takes 0.9 seconds and falls back when it is let go on the way. **`kit.bolt(0.5)`**, a bolt or a key, stays where it is. `held[0].seen_at(p.between)` is 1 in its place and 0 off, for the picture; `did` is for the sounds, `.Off(hard)` or `.In(hard)` in the step in which it came off or got into its place, and `moves` for the scraping. `work(0, -1.0)` puts it back, only while both leaves are shut. A `kit.Fastening` works by itself too, for a chest or a hatch.
- **Each leaf is a `HingeDoor`**, `left` and `right`, with all that one can do: `drag`, `push`, `solid`, `seen_at`, `speed`, `rattled`. Set their `heavy` after `kit.gate` for others than steel: 4.2 as it stands, 1 a door of a room.
- **A blow:** `g.gate.struck(fist, 1.0)` makes the leaf that is hit shiver a few millimetres in its frame for not quite half a second, and the other one a little. It always holds: nothing breaks, and nobody is moved. Only `seen_at` shows it. `g.gate.shakes()` goes from 1 to 0 with it, for a blow harder than 1 from as much as 1.5: hang a lamp's flicker or a rattle on that. A single door has `struck` and `shakes`, too.
- **What falls:** `p.falls_off(g.seed, "lintel", left, right, p.time - g.struck_when, kit.Falling { color: kit.rgb(0xDCE8F0) })` along the edge between two places. Let `struck_when` begin at -100, or it falls as the game starts. Dust sinks at 0.5 metres a second (`falls`), frost at 1, rust at 3. `bright` belongs far below 1 in a dark room.
- **An ear on the steel:** `kit.Doorway { ear: g.ear, ..g.gate.left.doorway(0.85) }` in the openings for `g.rooms.hears`: at 1 one hears what is behind it much better. Let it grow over half a second.
- **In a save:** `g.gate.save(mut s, "front")`, and `g.gate.load(s, "front")` in the game's `load`: a bolt half drawn is so again. A blow that still shivers isn't kept.

A whole one, with paint, rust and rivets to take along: [The Steel Door](https://github.com/dnh33/bloodwick/blob/main/docs/examples/steel-door.blood).

## Small creatures that jump

A `kit.Jumper` is a ball that sits on something, crouches, and flies along a curve to the place that the game chose. What it can hold on to are `kit.Seat`s: a place and a turn. Each step make the list anew, once everything else has moved: **the level first, in its order**, for what it bumps into is counted by that number, and then whatever else there is, always in the same order. **Take nothing out of the level** while somebody sits: all numbers behind it would move, and who sat on the man would sit on the next one. A box that is gone goes far below instead, `g.level[3] = g.level[3].moved_to(kit.vec3(0.0, -900.0, 0.0))`, and whoever has `on() == .Some(3)` gets a `hit(kit.Vec3 {})` first.

```blood
let seats = kit.seats(g.level)
seats.push(kit.seat(g.man, g.man_yaw))                  // MAN: somebody, by where he stands and his yaw. A joint: kit.Seat { at: hand.at, turn: hand.turn }
seats.push(g.eye.seen(1.0).seat())                      // EYE: the camera

if g.imp.does == .Sits && g.rest == 0 {
    let back = kit.Perch { seat: MAN, at: kit.vec3(0.0, 1.3, 0.2), out: kit.vec3(0.0, 0.0, 1.0) }       // by his own axes: ahead is -z
    if g.imp.can_reach(back, seats, g.level) { g.imp.jump(back, seats) }
}
match g.imp.step(seats, g.level) {
    .Landed => if g.imp.on() == .Some(MAN) { g.imp.holds = .Some(HAT) }        // it takes the hat along on its next jumps
    .Leapt | .Slipped | .Nothing => {}
}
```

- **Where to?** On anything solid: `kit.ray(g.imp.at, way).first(g.level, 9.0)` gives a `Hit`, and `kit.perch(seats, h.which, h.at, h.normal)` the goal. `can_reach` says whether the curve there is free as things stand now. If something gets in the way later, it lands on that. People and the camera aren't solid: it lands on them only as its goal, or by `settle`.
- **A player has to see where it will land.** It crouches for `warns` steps first, 24 by itself. From then on `lands()` tells the place, the way out of the surface and how many steps are left, for a ring that closes there, and `path(k)` the rest of the curve, for dots along it. For a jump at the camera say it in words or by a sound.
- **Stepping aside:** with `imp.follows = 0.6` it stops following a goal that moves after 0.6 of the flight. If that has moved more than `grabs` metres by the end, the jump misses and it falls. With 1, as it is by itself, it never misses; keep that for a car.
- **Hits, in the air too:** `limb()` is all of its way in this step, to be asked beside everybody else's limbs: `kit.first_limb(limbs, eye, eye.plus(way.times(40.0)), 0.0)`. Then `hit(way.times(2.0))` for each shot. It leaves its curve and falls, holds on to the first solid that it meets, and can jump again. With `limp = true` it drops from wherever it is, bounces, comes to rest and stays there. Damage is the game's own number.
- **What it carries** is the number in `holds`. It stays through jumps and falls until the game takes it away. Draw it at `g.imp.seen(p.between).point(kit.vec3(0.0, 0.1, 0.0))`.
- **Draw** at `seen(p.between)`: `at` is the ball's middle, up is out of what it sits on, ahead is where it goes. What sits on the camera needs `seen_on(EYE, p.camera.seat(), p.between)`, or it trembles.
- `speed`, `arc` (how high the curve rises, as a share of its length) and `radius` are its own. Up to a wall, a ceiling or a roof it is the same curve: it leaves outwards and comes from outside.
- A solid that runs into it takes it along. It doesn't walk or crawl, and it doesn't feel other jumpers.

[The Grey Yard](https://github.com/dnh33/bloodwick/blob/main/docs/examples/jumpers.blood) has four of them in a yard with a car, a man and his hat. In [The Grey Hunt](https://github.com/dnh33/bloodwick/blob/main/docs/examples/grey-hunt.blood) they are shot out of the air with a `kit.Gun`, also by touch.

## A bag with a grid

`kit.pack_grid(8, 5)` has 1 to 16 cells a side and holds up to 128 things. The first cell, (0, 0), is at the top left.

```blood
let id = bag.auto_place(kind, 3, 2, 1)          // the first place it fits, row by row, then turned; .None: full
if bag.at(col, row) is .Some(item) {
    let moved = bag.move_item(item.id, item.col, item.row, !item.rotated)
}
```

What doesn't fit leaves the bag as it was. In a save: `g.bag.save(mut s, "bag")`, and `g.bag.load(s, "bag")` in the game's `load`.

## Effects that last a while

Keep `fx: kit.Statuses` in the game, begun with `kit.statuses()`. In every step:

```blood
if chilled { g.fx.apply(kit.Effect { tag: COLD, left: 90, strength: 0.4 }) }          // left: steps
g.hero.steer.speed = speed * (1.0 - g.fx.strength(COLD))
if g.fx.step().contains(COLD) { g.warm = true }                                        // what ended in this step
```

The same tag again: `.Refresh` keeps the longer time and the greater strength, `.Stack` adds both up to `max_steps` and `max_strength`, `.Ignore` leaves the first one alone. Up to 64 tags at once. In a save: `g.fx.save(mut s, "fx")`, and `g.fx.load(s, "fx", 64, 90, 1.0)` in the game's `load`, for at most 64 tags, 90 steps and strength 1.

## Footprints

`kit.trail(64, 720)` keeps up to 64 prints for 720 steps each. In `step`:

```blood
g.tracks.step()
if in_mud { g.tracks.coat(MUD, 4) }                     // the next four prints are of mud, each a little fainter
if g.hero.on_ground() && g.hero.at.far_from(g.last) > 0.7 {
    if g.tracks.stamp(g.hero.at, g.hero.steer.velocity, 0, g.left) { g.left = !g.left }
    g.last = g.hero.at
}
if g.tracks.seen_by(g.eyes, g.guard, g.guard_yaw, g.level) is .Some(print) { g.memory.told(print.at, .Sight) }
```

Draw `g.tracks.marks()`, the oldest first. `strength` fades with age and with the coat. `clear()` wipes all.

## Finding a way
Whatever walks finds its way with one `kit.Ways`, a map of where one can stand. In `start`, make it from the fixed solids and the radius of who walks, in metres. Then in each step:

```blood
// in `start`: ways: kit.ways(level, 0.4)
g.ways.lead_to(g.hero.at)
g.wolf.step(g.ways.from(g.wolf.at), false, false, g.level)
```

- The way is counted once, outwards from the goal, and any number of walkers read it. It is counted again only when the goal comes to another place, so call `lead_to` in every step. Walkers with goals of their own need a map each.
- The first `lead_to` looks at all the ground within reach, which takes a moment in a large level. Call it once in `start`, too, so that it belongs to the loading.
- `from(at)` is which way to go, 1 long and level, or `kit.Vec3 {}` at the goal and where there is no way. `far(at)` is how many metres it is on foot, about, or `.None`: ask it before a creature sets out, and let it do something else when there is no way.
- `g.ways.reach = 80.0` counts further than the 40 metres it does by itself, up to 1000.
- **Another size:** `kit.ways_for(level, 0.3, 0.6)` for one that crawls under tables, `kit.ways_for(level, 0.6, 2.4)` for a giant. `kit.ways` takes somebody of 1.75 m.
- It takes steps of a little under half the radius (0.19 m for a radius of 0.4) and slopes of up to about 45 degrees, as the walker does, and nothing jumps or climbs. It looks at the ground every half metre, every quarter for narrow walkers, so a ledge finer than that can escape it. Leave a gap that they are to get through a hand wider than they are.
- **Its limits:** a map is at most 2 km across (1 km for walkers of 0.2 m and less), round the middle of all solids in its list. So leave out what stands far off, a moon or mountains, or the middle isn't your level. A cell keeps the lowest 32 floors, and a radius over 4 m counts as 4.
- **A door that shuts:** the map knows each solid by its place in the list. `g.ways.remove_solid(index)` opens a way, `g.ways.replace_solid(index, door)` shuts it again or moves what stands there, and `g.ways.add_solid(crate)` gives the number of something new. Call them only when something changed, and keep the list for the walker in step. The next `lead_to` counts the way round it. A shut door that the creature can open stays out of the map: the way leads through it, and the game opens it when the creature stands there.
- It only says which way: the walker still collides with everything, also with what the map doesn't know.

**Several of them** also have to keep out of each other. `kit.Herd` does it, and remembers who has arrived, so that they stand still round the goal instead of pushing for ever:

```blood
// in `start`: herd: kit.herd(0.4), and herd.stops = 1.4 when somebody stands at the goal
g.ways.lead_to(g.hero.at)
let go = g.herd.step(g.ways, [w.at for w in g.wolves])
for k in 0..g.wolves.len() {
    g.wolves[k].step(go[k], false, false, g.level)
    g.figures[k].step(g.wolves[k].at, g.herd.looks(k))
}
```

- `looks(k)` is where number `k` faces: where it goes, turning softly, and at rest as it came. `arrived(k)` is true for who stands there: play its clip for standing.
- When one is gone, call `g.herd.leave(k)` together with taking it out of your list. New ones go to the end.
- In a save: `g.herd.save(mut s, "herd")`, and `g.herd.load(s, "herd", 12)` in the game's `load`, for at most 12 of them. `start` makes the map, so tell it again in `load` which doors are shut.
- Who has somebody close ahead slows down, so a crowd goes through a door one after another and comes after a running hero more slowly than one alone.
- Walkers with goals or maps of their own keep apart by `let room = kit.apart_all(0.4, places)`, once in a step, and `way.plus(room[k]).at_most(1.0)`. Take all places before anybody moves.
- A whole one, with a table, a ramp, steps and a door that shuts before three walkers: [Find the Way](https://github.com/dnh33/bloodwick/blob/main/docs/examples/find-the-way.blood).

## Not in it
Things that stack, and ground made of triangles to walk on (`kit.ground` is only drawn).

## Figures
Models with a skeleton that move: a person, a fox. What is stiff in itself, a golem or a robot, needs none: it is models that hang on each other, see "An opponent of stone or metal" in `docs/looks.md` of the engine. Any ordinary `.glb` will do, whatever its size and its joints' names. Name the file, keep an actor in the game, tell it in every step what it does, and draw it:
```blood
// in `impl kit.Game for Play`; the files lie in assets/
fn figures() -> Vec<str> { ["fox.glb"] }

// in the struct `fox: kit.Actor`, and in `start`: 0.7 m tall, whatever the file's units are, with its feet at `place`
fox: kit.actor("fox.glb", 0.7, place),

// in EVERY `step`, after the game's own rules, also when it is won or lost: who isn't stepped stands frozen
g.fox.play(if g.fast { "Run" } else { "Walk" })              // the same clip goes on, another fades in
if near { g.fox.look("neck", g.ball) } else { g.fox.look_away("neck") }
g.fox.step(g.at, g.way)                                      // last: where its feet are, and which way it goes

// in `draw`
p.actor(g.fox)
p.held(g.man, "hand.R", kit.Thing { shape: .Model(0), at: kit.vec3(0.0, -0.1, 0.0) })    // a sword: it turns with the hand
p.hangs(g.man, "hand.L", kit.Thing { shape: .Model(1), at: kit.vec3(0.0, -0.2, 0.0) })   // a lantern: it stays upright
p.lamp_on(g.man, "hand.L", kit.Lamp { at: kit.vec3(0.0, -0.2, 0.0), color: kit.rgb(0xFFB040), reach: 7.0, bright: 2.0 })   // and its light
```
- **At a barrel's end:** a muzzle flash, a tracer and a laser have to stay at the gun while the arm swings, and the rules mostly don't know where a joint is. `p.sprite_on(g.man, "hand.R", kit.Sprite { look: .Spark, at: kit.vec3(0.0, 0.05, -0.6), tail: kit.vec3(0.0, 0.05, -0.45), size: 0.15, color: kit.rgb(0xFFD080), bright: 6.0 })` is a flash 60 cm ahead of the hand, by the axes of `p.held`. `p.line_on(g.man, "hand.R", barrel, g.hit, 0.02, kit.rgb(0xFF3020), 4.0)` is a line of light from there to a place in the world; where a shot hits is worked out in `step` as always, from the game's own numbers, so the barrel and that place may be a few centimetres apart. `p.tether(from, to, width, color, bright)` joins two ends, each `kit.End { at }` in the world or `kit.at_joint(g.man, "belt", at)`. `p.lamp_held` is `p.lamp_on` for a light that turns with the hand, on a gun. All of them show once the figure's file is there.
- **`orc model assets/fox.glb` first:** it draws the figure, and on a second sheet each clip at 12 moments with the second under each (`--clip Walk` one clip larger), and tells the names of its clips and joints. Look at both sheets. A name that isn't in the file stops the game at the next picture, with those that are: so draw every actor with `p.actor`, also one that lives for a moment, and run `orc play`. `orc check` finds it before that, where the name stands as plain text in the call. **Every figure needs its line in CREDITS.md**, as every model, picture, font and sound: `- assets/fox.glb: WHO MADE IT, WHERE FROM, LICENCE`.
- **Tell it once in `start` as well,** `play` and `step` with a way: until its first step an actor stands as the file has it at rest, often with its arms out, and looks ahead. A game that begins again with `g = Play.start(..)` shows that for a picture, too.
- `play` goes on where a clip was while that is still fading out, and else begins at its start.
- With no way at all, `kit.Vec3 {}`, it stays turned as it is. It turns round by itself, not at once.
- **Feet that keep up with the ground:** `g.fox.pace = speed / (1.54 * 0.7)`. The 1.54 is how fast the clip's feet go, in heights a second: `orc model` tells it for each clip. The 0.7 is how tall the actor is; with 0, which leaves it as large as in its file, take the height there. A clip looks right near the speed it was made for, and like slow motion far below it. It is near for a walk and rougher for a run: look from the side at a play that walks at once, `orc see walk --strip 12 --for 1s --from 0,1,5 --to 0,0.5,0 --lens 25`: the foot that is down has to stay at one place. `pace` counts only for `play`.
- A file without a clip for standing: `stay("Walk", 0.85)` stands as the clip has it at that second. `orc model` names the best second for each clip, one with all feet down. Many walks have none, a leg would hang in the air; then `stay_between("Walk", 0.67, 1.7)` stands halfway between two steps, and `orc model` names those two. With neither of them take a file that has a clip for standing. A clip without a name is called `clip 1`, `clip 2`.
- `play_once("Jump")` plays one time and stays at its end: call it in every step while the jump lasts. After a pause it begins anew; `again("Jump")` begins anew in the middle of it, so call that in one step only.
- **Only an arm, over what the rest does:** `play_on("shoulder.R", "Carry")` until `stop_on("shoulder.R")`. `play_on_once("shoulder.R", "Wave")` goes by itself, and one call is enough. It is that joint and all that hangs on it: take one that the clip moves, for the left arm stands still in a wave of the right. `orc model` tells the uppermost joints that a clip moves; what hangs on them goes along, and may move by itself, too.
- **What is held** is any thing; `.Model(0)` is the first `.model(..)` of `about`, for figures have a list of their own. It has its place in metres from the joint, by the figure's axes: ahead is -z, its right +x, up +y. With `p.held` these turn with the joint from how it is at rest, so in a figure that rests with its arms out they lean when the arms hang down. With `p.hangs` they turn only as the figure does.
- Somewhere else at once, after a fall or at the start of a round: `g.fox.jump_to(place)`. If the very next `step` has a way, it looks there at once, too; else it turns round as ever when it goes.
- **How long a jump or a blow lasts is the game's own rule,** a number of steps, never the file's: the game doesn't know the file, and goes the same way before it has come. Nor does it know where a hand is, unless you give it the bones: see "Where a joint is" below. Without them let shots start from places of its own, and touch things with a `Walker` or a solid of its own, which the figure only follows.
- No shadows from lamps, and a room's mirror doesn't see them.
- **Faces.** `g.man.shape("smile", 0.8)` brings a shape key (morph target) of the file, 0 none of it and 1 all. It goes there softly and stays until another call, `0.0` lets it go, and it comes on top of what the clip does. `orc model` lists the names. A mouth that follows a voice needs to be faster: `g.man.shape_in("jaw", loud, 0.02)`, the last number being about the seconds to halfway. `g.man.blinks(["blink"])` once in `start`, or `["blink.L", "blink.R"]`, and it blinks by itself, each actor at its own times. All meshes with a shape of that name change together, so teeth and brows go along with the face. At most eight shapes of a mesh show at once, the strongest. As with clips, a name that isn't in the file stops the game with those that are.
- Eyes that are joints of their own follow somebody with `look`, as a neck does: `g.man.look("eye.L", place)`, the same for the right one, and `look("neck", place)`.
- Not in it: an arm that points.

### Feet that stay where they came down
With `pace` the feet slide a little in every turn, stop and start, and on steps they hang in the air or stand in the stone. With `stride`, `stands` and `ground` each foot stays where it came down until its next step, soles lie on steps and slopes, and the hips go down as far as the lower foot needs.
```blood
// in EVERY `step`, before `g.fox.step`
g.fox.ground(g.level)                                           // the solids it walks on; it keeps those that are near
if walking { g.fox.stride("Walk", 0.7, 1.07, [0.13, 0.66]) } else { g.fox.play("Idle") ; g.fox.stands() }
g.fox.step(g.hero.at, way)
```
- **The three numbers are the clip's own,** `orc model` tells them: heights a second that its feet go, how long it is, and when each foot comes down. For `Walk` and `Run` begin with the same foot, and they change into each other in step.
- The clip goes on by the way covered, not by time: `pace` isn't needed, and one that is stopped by a wall stops walking. Slower than the clip it takes shorter steps, and shorter ones uphill and downhill.
- `stands()` belongs to any clip in which it stands: the feet stay, and when it is turned or pushed they come after, one at a time. It turns no faster than its feet can step round, half round in three quarters of a second, so let it turn before it goes. In a jump, a fall or a crawl call neither of them, and the feet do what the clip does.
- **It is made for walks.** Look at a clip that floats, with both feet in the air for long: it goes on floating. Steps up to about 0.2 m and slopes up to about 30 degrees, for two to eight legs. A creature on a wall or a ceiling can't use it.
- The rules find the same feet with `bones.joint`. Bones that `orc bones` wrote before there were feet don't know them; `orc check` says so.
- Where it stops, the foot in the air takes one more step on the spot, a quarter of a second. Give a walker some `steer.grip` instead of stopping it at once.
- To see it, and the difference: [Standing Feet](https://github.com/dnh33/bloodwick/blob/main/docs/examples/standing-feet.blood).

### Where a joint is, for the rules
Which limb does a blow meet, where is the blade in that hand? `orc bones assets/fox.glb` writes the figure's joints and clips, without its shape and pictures, into `fox_bones.blood` in the game's own `game/`, a part of its code. So the rules have them from the first step on, and answer the same in every replay, on both computers of a game for two, and whether anything is drawn or not. It is the joint of the picture at the end of the step, to the bit, with all that clips, fades, `play_on` and `look` do to it.
```blood
// in the struct `bones: bones.Bones`, and in `start`: what can be hit, from joint to joint, and how thick it is all round
bones: fox_bones().limb("shoulder.R", "elbow.R", 0.06).limb("elbow.R", "hand.R", 0.045),

// in `step`, after `g.fox.step(..)`
let hand = g.bones.joint(g.fox, "hand.R")                             // hand.at in the world; hand.turn.apply(kit.AHEAD) is ahead for what it holds
if g.bones.first(g.fox, tip_was, tip, 0.01) is .Some(met) {           // a blade's tip, a centimetre thick, on its way in this step
    // met.limb 1 is the second `limb` above; met.along 0.8 is near the wrist; met.at on its skin, met.out away from it; met.way: when, 0 to 1
}
```
- **A blade** is more than its tip: ask for three or four points along the edge, each from where it was in the step before to where it is now, and take the one with the least `way`. With both places the same it is asked what is there.
- **One actor after the other:** the first question about an actor after its step poses it, and all others about it cost next to nothing. A pose is 0.004 ms for 16 joints and 0.02 ms for 65 in our measurement, so 32 bodies of 65 joints are half a millisecond. Ask only those that a blow can reach.
- One `Bones` serves all actors that show the same file, and stops the game when it is asked about another one, or for a joint that isn't there. `orc check` finds such a name before that, where it stands as plain text.
- **After every change of the file run `orc bones` again;** `orc check` says so when it was forgotten.
- It adds about 65 KB to the game for a clip of 1.5 seconds with 65 joints, and nothing to one that has none. A game for two puts all of it by with every step, so leave clips that nobody plays out of the file.
- A body whose joints the game sets itself (`p.bones`) has its places already: give them to `kit.first_limb`.

### Wounds: marks that go along with a figure
```blood
if g.bones.first(g.fox, tip_was, tip, 0.01) is .Some(met) {           // `g.bones` as above, with its limbs
    let m = kit.Mark { at: met.at, turn: kit.facing(met.out), wide: 0.14, high: 0.24, deep: 0.08, seed: g.steps, wet: 1.0, grown: 0.1 }
    g.bones.mark(mut g.fox, met.limb, m, 4.0, 60.0)                   // it has spread after 4 seconds and is dry after 60
    g.bones.mark(mut g.fox, met.limb, kit.Mark { stain: .Cut, wide: 0.03, high: 0.09, ..m }, 0.5, 0.0)
}
```
The mark is a `kit.Mark` as in "Marks that stay" below, given as it lies in the world at that moment. From then on it belongs to the actor: `p.actor(g.fox)` shows it, it sits on the skin wherever the joints carry it, bends where the skin bends, and never falls on the wall behind it or on what an arm passes by. `Actor.step` lets it grow and dry, so it is the same in every replay.
- **Without a blow,** or without the bones in the rules: `g.fox.mark(kit.BodyMark { joint: "head", mark: kit.Mark { at: kit.vec3(0.03, 0.1, -0.1), .. }, grows: 3.0 })`, with `at` and `turn` by the axes of `p.held`: metres from the joint, ahead is -z.
- **Stains:** `.Blood`, `.Cut` (one open cut along the mark's height; lay blood below it), `.Scratches`, `.Soot`. Blood runs towards the mark's own bottom and stays so when the body turns or falls. `grown` 0 to 1 is how far it has spread, and works for `p.mark` too.
- `deep` reaches through to thin things: about the thickness of the limb, 0.05 on a hand, 0.15 on a chest under cloth.
- **On its own body** a mark lies on all that is in its box while the body stands at rest, as its file shows it. A large one on a thigh also reaches the other thigh, or a hand that hangs beside it, and goes along with that hand. Keep `wide` and `deep` small where limbs are close at rest.
- **Times:** with `grows` a mark begins at its `grown`, and at nothing yet if you don't name one. With `dries` it begins at its `wet`, and wet if you don't name one.
- **Eight on one figure;** the ninth takes the place of the oldest. `g.fox.marks` is the list, `g.fox.marks.clear()` washes it. A body out of several files is several actors: each has its own marks.
- **Less gore:** `p.less_gore = true` leaves out all blood and cuts, on figures and in the room; soot, scratches and writing in them stay. Give players a switch for it.
- **Ready behind the loading page:** the first wound needs a shader of its own. Give a figure in the first picture, or in a `place`, one mark with `much: 0.0`, and take `stain: .Soot` for it: `less_gore` takes blood out before the painter sees it.
- **What it costs:** each pixel of a figure looks through that figure's own marks, so only bodies near the camera cost something. A picture in which nobody has any is drawn as before. Not timed on a graphics card yet.
- **Not in it:** writing, small pictures and all mirrors.

**On things:** a body whose joints the game sets itself (`p.bones`), a creased face, a door, a mask. The game keeps one `kit.Worn` for each thing that can be hurt:
```blood
g.hurt.hit(arm, .Some(joint), kit.Mark { at: met.at, turn: kit.facing(met.out), wide: 0.14, high: 0.24, deep: 0.08, seed: g.steps }, 4.0, 60.0)
g.hurt.step()                       // once in every step: it spreads and dries
p.add_worn(arm, g.hurt)             // in `draw`, in place of `p.add(arm)`
```
- `hit` takes the mark as it lies in the world, the thing as it stands in this step, and the joint whose skin was met: the very `kit.Bone` of this step, which `kit.first_limb` helps to find. `.None` for a thing without joints. Work the joints out in one function that `step` and `draw` both call.
- `g.hurt.mark(m, grows, dries)` lays one by the thing's own axes, in metres from its middle, as the thing was made: before its turn, its joints and its poses.
- The rest is as on figures: eight on one thing, `grows`, `dries`, `less_gore`, and one with `much: 0.0` and `stain: .Soot` in the first picture makes the shader ready. A thing that is coated, frosted, creased or has a surface of its own (`own`) needs another shader each, so give the mark to one of those too.
- Not on glass, on hair as thin as a ribbon, or on a thing that shows a small picture (`screen`).

### Parts that come off
```blood
// in the struct `bones: bones.Bones, pieces: Vec<kit.Piece>`, and in `start`: what can be cut through, and which part of a body it is
bones: fox_bones().limb("shoulder.R", "elbow.R", 0.06).comes_off(.Arm).limb("elbow.R", "hand.R", 0.045).comes_off(.Forearm).ball("head", kit.vec3(0.0, 0.1, 0.0), 0.11),

// in `step`: a blow that met something, as above. The last number is how it sends the piece off, metres a second
if g.bones.first(g.fox, tip_was, tip, 0.01) is .Some(met) { if g.bones.cut(mut g.fox, met, kit.vec3(1.0, 1.5, 0.0)) is .Some(piece) { g.pieces.push(piece) } }
for i in 0..g.pieces.len() { g.pieces[i].step(g.level) ; let _ = g.pieces[i].kick(g.feet, 0.2, g.velocity) }

// in `draw`
for q in g.pieces { p.piece(q) }
```
The blow takes the limb off at the nearest of its cuts, which lie about every five centimetres, with all that hangs on it. Both ends are closed as a body is inside: skin, fat, each muscle, sinews, vessels, and bone with its marrow, where they lie in that part of a human body. The edge is torn, blood runs down the skin and drops hang from an end that looks at the ground. The next blow on the same limb takes the next piece, up to its beginning. The file needs nothing ready for it, and the same blows do the same in every replay.
- **What falls** is a `kit.Piece`: it hits walls and the floor, slides, comes to rest and falls on when what it lies on goes, down a hole too. `level` is the list of solids that a `Walker` gets. `kick` is a foot, or anything round, that walks into it; `push` is a blow. `piece.limbs()` with `kit.first_limb` tells whether something meets it. Take the oldest out of the list when there are many: each costs as much to draw as a figure of its own.
- **What is gone is gone for the rules:** no blow meets it, and what its hand held is no longer drawn. `g.bones.has(g.fox, "hand.R")` says whether a joint is still on it: ask it before the hand strikes or shoots, and let what it held fall.
- **The body stands on** without its legs or its head, and plays its clips. That it falls or dies is the game's rule: `if !g.bones.has(g.fox, "foot.L") { .. }`.
- **Fingers** are limbs too: `.limb("index.R", "index.tip.R", 0.01).comes_off(.Finger)`.
- **A round part** without a second joint, as a head, is a `ball` for blows. For it to come off, name the neck, from "neck" to "head", with `comes_off`.
- **Skin and cloth:** flesh closes what has a material whose name begins with `skin`, and a sleeve or a trouser leg round it stays open. In a figure without such a material it closes the innermost shell round the bone. Hair and a chin that hang on the head go with the head.
- **A cut of your own,** at any place and at any slant, without a blow: `g.fox.cut(kit.Cut { joint: "elbow.R", at: .., out: .., flesh: .Forearm })`, by the axes of `p.held`: metres from the joint, on the bone, and the way towards the end that goes. `down` is where the blood runs, by the same axes; left out, it runs as if the body had stood as in its file. It makes no piece. `g.fox.cuts.clear()` makes the figure whole again.
- **Less gore:** with `p.less_gore = true` every figure is drawn whole, no piece is drawn, and the rules stay as they are.
- **Ready behind the loading page:** the first cut needs a shader of its own. In a `place`, draw the figure once with a cut, as `a.cut(kit.Cut { joint: "hand.R", out: kit.AHEAD })` on a clone.
- **What it costs:** each blow makes two meshes once, of the body and of the piece. That took 20 to 65 ms with a figure of 26,000 triangles and 50 to 75 ms with one of 86,000, more with each cut that it has already, so some pictures come late: a short stop on the hit (`kit.Impact`) hides it. After that a figure that lost something is drawn by itself, and no longer in one go with others of its file. A picture in which nobody lost anything is drawn as before. Not timed on a graphics card yet.
- **Not in it:** bodies whose joints the game sets itself (`p.bones`), blood that spurts or runs on the ground (lay a `kit.Mark` there), and a limb that hangs by a thread.

## Sound
`step` has a third argument, `mut s: kit.Sound`. One line where it happens:
```blood
s.play(.Pass, kit.How {})                                           // once, in the step in which it begins
s.play(.Hit, kit.How { loud: 0.8, at: .Some(rock), reach: 200.0 })  // at a place in the world, heard 200 m far
s.hold(.Engine, kit.How { loud: 0.5, pitch: 0.7 + speed / 60.0 })   // a loop: in EVERY step in which it is to be heard
```
- Once: `Boost`, `Pass`, `Near` (something just missed), `Hit`, `Break`, `Win`, `Lose`, `Step`, `Jump`, `Land`, `Click`. Loops: `Engine`, `Wind`, `Sea`.
- **`play` belongs behind a condition that is true for one step**: `if hero.steer.jumped { .. }`, a count that has just grown, or for a landing `if !stood && hero.on_ground() { .. }` with `let stood = hero.on_ground()` before `hero.step`. Without one it sounds sixty times a second.
- Footsteps: `orc model` says for each clip when a foot comes down, in seconds of the clip. After `g.man.step(..)`: `if g.man.passes("Walk", 0.8, [0.3, 0.7]) { s.play(.Step, kit.How { at: .Some(g.at) }) }`; the 0.8 is how long the clip is. Whoever stops sets a foot down, too, and no clip passes there: one quieter `.Step` in the step in which the walk ends. A play only counts sounds, so look at one of these moments: `orc see win --at 7.6s`, or a strip from there, `--strip 12 --at 7.6s --for 1s`.
- Several loops of one name: hold them in the same order each step, the lasting ones first. The page tells them apart by it.
- The same sound twice in a step is heard once, the louder one. More than 64 in a step is a fault.
- Hand it on as `mut s` where a part of the game asks by itself. It never changes a play.
- `about` changes one, `.retune(.Hit, kit.Tone { like: .Hit, pitch: 0.8, body: 0.9 })`, or adds one, `.sound("gate", kit.Tone { like: .Pass, bright: 0.8 })`, which is then `.Own(0)`. `like` has to be said each time, and a loop stays a loop. A `Tone` has `pitch`, `long`, `bright`, `body`, `rough`, `room` and `seed`.
- **Files of your own**, .wav or .mp3 below `assets/`: `.sound_file("gate", "gate.wav")`, and for a loop `.loop_file("rain", "rain.wav")`. They are `.Own(k)` too, counted together with `.sound(..)` in the order in which they stand. Take a .wav for loops: many an .mp3 begins with a short silence. A long loop such as music is too big for that, so give an .mp3 a tenth of a second more before (its end) and behind (its beginning), and say which part goes round: `.loop_part("music", "music.mp3", 0.12, 55.38)`, from 0.12 s on, 55.38 s long. ffmpeg makes such a file from a loop of 55.38 s: `ffmpeg -stream_loop 2 -i loop.wav -ss 55.26 -t 55.62 -c:a libmp3lame -q:a 2 music.mp3`. Hold music in every step, on the title and after the end too, with a small `loud`. One piece is enough: a minute in stereo takes 23 MB of memory, and two parts of one file take it twice. A file sounds the same each time, so give steps from one a `pitch` of their own. **Each needs its line in CREDITS.md** before `orc publish` takes the game: `- assets/rain.wav: WHO MADE IT, WHERE FROM, LICENCE`. If you don't know, don't guess: ask whoever brought the file, or take it out.
- **One of many in a file:** `.cut("step1", "steps.wav", 0.50, 0.35)` plays 0.35 s from 0.5 s on, once. A dozen steps out of one walk, never the same twice running, are what makes feet sound like feet; one file that is pitched up and down doesn't. Take a .wav: unpacking may move an .mp3 by a twentieth of a second.
- **Many of one kind:** `.cuts("step", "steps.wav", 0.0, 0.3, 12)` cuts twelve steps of 0.3 s that lie one after the other in one file, step0 to step11. They count as twelve among the `.Own(k)`. In `start`, `Play.about().several("step")` finds them by their name, so nobody has to count, and in the game it draws from them, never the same twice running: `s.play(g.feet.next(g.seed), kit.How { .. })`. `Play.about().own("gate")` finds a single one. What `about` says of "step" is meant for all twelve.
- **A gun out of layers:** no single file makes a shot. Take a click and crack of a few hundredths of a second, a body from a real recording, a thump below 120 Hz, a `.cuts` of four to six for each, and play one of each in the step in which it goes off. `.hushes("crack", 0.22, 0.55)`, and the same for the other layers, lets all else step back to 0.22 at once and come back within 0.55 s: that makes it loud, not its number. Those named there also keep their first sharp thousandths of a second, which the page presses flat in all other loud sounds. **Name every layer there**, or the shot pushes down its own thump. A body that is gone after 50 ms is a click, however hard it hits: take a recording with a tail of its own, 6 dB under the first 50 ms at 50 to 150 ms, about 11 at 400, 17 at 600, and away within a second or so on one smooth fall. A little of the room (`.echo`) comes on top, so it changes with the room. `Gun` says when each part of the action is heard: `did.pulled` the bolt back, `did.ejected` forward, and `gun.clinks()` where an empty shell touches the floor, and how hard. [The Grey Hunt](https://github.com/dnh33/bloodwick/blob/main/docs/examples/grey-hunt.blood) has all of it.
- **Many spoken lines, or long music:** `.packed("radio_12")` in `about`, for each of them. Three seconds of speech are 20 kB as an .mp3 and 580 kB unpacked, and without it all sounds are unpacked with the first one and stay: 125 such lines take 72 MB, which a phone may not have. A packed one is unpacked when it is wanted and let go about ten seconds after it was heard.
  - Say `s.soon(line)` in the step about a second before, and it is heard in its step. For a scene out of `kit.cues`: `for c in g.scene.ahead(60) { s.soon(line_of(c.name)) }`. Said more than ten seconds ahead, say it again.
  - Nobody said it: it begins as late as unpacking takes, measured 3 ms for 3 seconds of .mp3 and 22 ms for 30 on one computer of ours, longer on a phone. The words on the screen don't wait for it. After a whole second it is left out. In a browser `orcSound.stats()` tells it as `waitedMs`, and `unpacked` how many bytes are held now and were at most.
  - Each needs a file of its own: `.sound_file`, `.loop_file` or `.loop_part`, no `.cut`. Leave steps, shots and blows as they are: they are short, come often and have to be there at once. The first line of the game takes `.preload` beside it.
- **The whole gun at once:** `kit.gun_voice()` plays each part in its step. Give it the layers (`fires`), and what else the gun has: `pulls`, `pushes`, `puts_in`, `clicks`, `drops`, each with how loud. After `Gun.step`: `g.voice.says(did, g.gun, g.seed, mut s)`, or `says_at` for a gun in somebody else's hands.
- **Fear:** `kit.fear()` goes up at once and comes down slowly. `g.fear.step(how_much, covered)` says when the heart beats, faster the more there is to fear; `scares(1.0)` is for the moment itself. While something lies on one's head (`covered`), `g.fear.opens()` for `kit.Around` makes the world dull, and `g.fear.bangs()`, for one's own shot, clears it for a moment.
- **What rests is heard, too:** `kit.restless(38, 85)` for each creature says now and then, never evenly, that it stirs. So one knows where it is without seeing it. Also for drops and for creaking far away.
- **One that has to be found by ear:** `.ears("claws")` in `about` for a creature that is heard before it is seen: with headphones one knows whether it is above, or behind. `.keeps("claws")` too, so that it is never the one cut off when more than 24 sound at once.
- **A room that is heard:** `.echo("hall", kit.Hall { wide: 9.0, high: 4.0, deep: 14.0 })` in `about` works out how such a room answers, from its size and from what its walls keep (`low`, `middle`, `bright`: bare concrete and tiles 0.02, a furnished room 0.2 to 0.3, curtains 0.5). It counts among the `.Own(k)`. In every step in which one is there: `s.room(.Own(0), kit.Around { wet: 0.4 })`. All sounds then answer from its walls, the far ones more than the near ones, and going from one room into another fades over. `open: 500.0` lets only low tones to the ears, as under water. Bring recordings that are dry: a room in the file and one around it is one too many.
- `behind: 0.7` in `kit.How` puts a wall between a sound and the ears: duller first, then quieter. `.close("breath")` in `about` lets one of the game's own be heard past the room.
- **Through doors:** `kit.rooms([..])` in `start` takes the rooms as blocks that don't overlap, also the place before the house; a corner room is two with `kit.doorway(block)` between them. In each step say the openings, `let ways = [g.door.doorway(0.85), kit.doorway(arch)]`, and ask for every sound through them: `s.play(.Own(BANG), g.rooms.hears(eye, kit.How { at: .Some(fist), reach: 40.0 }, ways))`, `s.hold` for wind alike. It then comes from the last doorway before the ears, each shut door makes it duller and quieter, and the first centimetre is heard. 0.7 is a door of a room, 0.85 heavy steel, and up to 0.4 one can walk through it, as through a curtain. Give it the openings near by, twenty at most: many cost time for each sound. Two leaves are two doorways. What comes by two ways is heard between them, the clearer one more. In the same room nothing changes, and from a place in none of the rooms one hears it only faintly, as through walls. What hits the leaf itself is heard from the leaf: ask for that without `hears`.
- **One that lasts while a door moves**, such as a spoken line: `s.play` in the step in which it begins, and then `s.follow(.Own(VOICE), g.rooms.hears(eye, how, ways))` in every step. It gives what still plays its new place, loudness and dullness, and does nothing once it is over. A loop needs no `follow`, `s.hold` does it.
- **Voices, music and what is around:** `.channel("theme", .Music)` in `about`, `.Speech` for all that is spoken, `.Ambient` for wind, rain and hum; everything else is `.Effects`. While somebody speaks, music and `.Ambient` sink to about a third by themselves and come back after the last word (`.under_speech(0.5)` leaves more of them, `1.0` all), and a spoken word is never cut off because too much else sounds. `s.mix(.Music, 0.2)` in every step in which it is so makes a whole channel quieter, such as just before a scare. The player makes each kind louder or quieter in the settings (F1); there is a row for every kind the game has, and it needs nothing from the game.
- The page sees to the rest: sound begins with the first key or click, a hidden page is silent, M mutes once the game has asked for a sound, unless it uses M itself.
- **A sound that must not come late**, such as the first spoken word or a scare in the first seconds: `.preload("radio")` in `about`. The page fetches and reads it behind the loading page. Name only few, everybody waits for them. In a browser `orcSound.stats()` counts what was asked for, begun, too late and missing.
- **You can't hear it, so measure it:** `orc sound` lists every sound with its length, loudness and tones and finds faults, `orc sound hit` also draws it, and `orc check` makes them all once. In a play: `expect sound.hit >= 1`.

## Checks
```sh
node tools/test-packages.mjs kit plain # with the pinned compiler
node kit/plain/make-shader.mjs --check
kit/example/build.sh                   # puts the example together as a game's folder and builds it for the browser
node kit/example/play.mjs              # after it: plays it without a screen, and reads every drawing command;
                                       # with --write FILE.play it puts down what its own player pressed
```

## Looks
A game fills `kit.Picture` and never paints. What it gets without asking: sunlight with soft shadows (`packages/sun`), the sky mirrored in what is smooth, light that may be brighter than white with a tone curve that brings it to the screen, glow around whatever is bright, clouds, worn edges on boxes and cylinders, a little unevenness in every plain colour, smooth edges. So leave out painted shadows and stand-in lights, and don't fill large surfaces with full-strength or pure white colours: `0xE9E4D8` looks better than `0xFFFFFF`.

**Models.** Name them in `about`: `kit.about("Moon Race").model("ship.glb").model("ring.glb")`, files below `assets/`, and draw them with `p.add(kit.Thing { shape: .Model(0), at, turn })`. `color` tints a model, `size` stretches it. A file that is missing or broken stops the game with its name. `orc publish` takes the game only with a line in CREDITS.md for each file, and `orc check` prints the line to write: `- assets/ship.glb: WHO MADE IT, WHERE FROM, LICENCE`.
- With many models or sounds (some hundreds), split the fluent chain every ~200 calls (`let a = kit.about("Game").model(..)` then `a = a.model(..)`) or use `.add_models(["a.glb", "b.glb"])`, so Blood does not hit its expression nesting ceiling. Positional `.Model(n)` and `.Own(n)` indices stay the same.
- Metres, +y up, **front to -z**, the origin where the game puts it: the foot of a tree, the middle of a ship. glTF 2.0 in one `.glb`, triangles with indices and normals.
- One file is one thing, except a figure. What moves by itself, such as a wheel, is a file of its own with its pivot in the origin; what bends is below.
- Materials with colour, metal, roughness and emission; colours in the corners multiply the material's. Emission 1 in the file is 4 here, so it glows.
- Pictures inside the file, PNG or JPEG: colour, normal, roughness and metal (closed-in places in red), emission. Up to 512, 1024 and 2048 a side are shown on low, medium and high. Closed-in places are read from that same picture, not from one of their own. They are decoded on another thread; until then the material's plain colour stands there.
- Refused with a reason: node matrices, compressed meshes, cameras, lights, every extension but `KHR_materials_specular`. A file with bones stands as it was made unless the game moves its joints (next line); what is to play the clips of its file is a figure.
- **What bends by the game's numbers**, a face, a hand, a lock of hair: `kit.Thing { shape: .Model(0), at, bends: [smile, blink, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], sways: 0.01 }`. `bends` adds the file's first eight shape keys (morph targets), each as much as said. `sways` is how far, in metres, what is loose moves by itself: loose is as far as the alpha of the corner colours is below 1. For a skeleton, push one `kit.Bone { rest, at, turn }` into `p.bones` for each joint of its skin, in the skin's order, and give the thing `bones: .Some(first)`: where the joint is in the model as made, where it goes and how it turns there, all in the model's own metres. A corner follows the three joints that count most for it. 1365 joints in a picture at most.
- **Glass:** a material with `alphaMode` `BLEND`; its alpha says how much it covers, 0.15 for clear glass and 0.6 for dark. One sees what is behind it, and it mirrors the sky, most at a flat angle. One thin layer that looks outwards, roughness near 0.05. From a roughness of 0.98 on it mirrors nothing: ink or shadow in the air. `MASK` is painted solid, and only the front of a triangle is drawn, whatever `doubleSided` says.
- As a rule up to 15,000 triangles for the hero, 3,000 for a thing, 500 for what stands there a hundred times, 150,000 in a picture, each counted once. The number that `orc check` tells is up to four times as large, because shadows draw everything again. All copies of one model are one draw for each material with pictures, and one for all the others together.

**Figures** (how to move one stands above) have the same light, shadows and materials as models, with these differences:
- Files of others do as they are: any units, for `tall` in metres sets the size, and the feet stand on the actor's place. The front in the file is +z, as glTF has it, and not -z as for a model; `front` on the actor is for files made another way: `orc model` reads it from the feet and gives the line to write, for example `fox.front = kit.vec3(0.0, 0.0, -1.0)`. Without it such a figure walks backwards.
- No glass: `BLEND` is painted solid, so hair and lashes made of see-through cards look better as real shapes. Both sides of every triangle are drawn.
- `color` tints the whole figure, `glow` is for its glowing parts as in a model, and what glows lights what is near it.
- What a hand holds is a thing like any other, with its own size in metres.
- However many figures there are of one file, each of its parts, a mesh with one material, is one draw. Each figure is posed anew in every picture, so a crowd costs the processor and not only the graphics card.

**Surfaces** of a thing without a file: `rough` (0 a mirror, 1 chalk), `metal`, and `glow` (1 is as bright as white in the sun, from 3 on it spills over). In a model `glow` is for its glowing parts: 0 as made, 1 twice as bright, -1 off. `casts: false` for what throws no shadow, such as a flame. `shaded: false` for what no shadow of others falls on: clouds made as a shape, for with sharp shadows on it a sea of clouds looks like snow. A coloured glow keeps its colour up to about 2; then it gets paler, as a real light does, and with 6 red is pink. 0.5 to 1 for a sign or a stone that shines, 1.4 to 2 for embers and lamps, 3 and more for what is to dazzle.

**Pictures of your own:** photographed wood, tiles or cloth, or concrete, stone and metal by `orc make` (`docs/models.md`, "Surfaces that repeat"), on boxes, cylinders and your own shapes. Name them in `about`, and give a thing the number:
```
.covering(kit.Covering { color: "oak.jpg", relief: "oak_relief.jpg", surface: "oak_surface.jpg", metres: 1.2, grain: true })
p.add(kit.Thing { shape: .Box, at, size: kit.vec3(2.2, 0.04, 0.64), covering: .Some(0) })
```
- **True size:** `metres` is how much lies across the picture's width. The picture is laid on in metres, so it stays as large when the thing grows, also while the game runs, and a stretched shape doesn't stretch it.
- **Files:** .png or .jpg below `assets/` that go on without a seam. `relief` is a normal map with its green pointing up (often `nor_gl`; one called `dx` has it the wrong way round), `surface` has red for how open, green for how rough, blue for how much metal (often `arm` or `orm`). Without them the thing is even and has its own `rough` and `metal`. Drawn at 512 dots a side at most on low, 1024 on medium, 2048 on high. Each needs its line in CREDITS.md.
- `grain: true` lets the picture's height run along the thing's longest side, as boards do: a photo of wood whose grain runs up and down is then right on a worktop and on a door. On an own shape or a model that isn't stretched it runs up. Otherwise a picture stands upright on walls and has its top ahead (-z) on what lies.
- The thing's `color` tints it, white leaves it alone. `seed` shows another part of the picture: give each door and each board its own, or all look the same. `rough` above or below 0.6 makes it duller or shinier.
- On a model it lies on the parts without pictures. Not on glass, hair or figures. On round things the sides go over into each other in a narrow band. 16 at most; things of one shape with other pictures are other draws. A game without any has the same shaders as before.
- A whole one, with a script that makes its pictures: [Pictures Of Your Own](https://github.com/dnh33/bloodwick/blob/main/docs/examples/own-pictures.blood).

**A surface of your own:** for what `stuff` hasn't, a game writes the surface itself, in WGSL: `fn surface() -> str { SURFACE }` in its `impl kit.Game`, beside `meshes`, with a text that has `fn surface(o: Own) -> Own { .. }`. Things with `own: .Some(n)` go through it, `n` from 0 to 14 is `o.which`, and it comes on top of their `stuff`, colour and pictures. A whole one: [A Surface Of Your Own](https://github.com/dnh33/bloodwick/blob/main/docs/examples/own-surface.blood).
- It is told `o.place` (where in the world, metres), `o.within` (the same from the thing's own middle), `o.uv` (where the point lies in a model's pictures, or the two numbers that `m.uv(corner, u, v)` gave a corner of your own shape, such as how far along a stream and across it), `o.view` and `o.far` (the way to the eye), `o.pixel` (metres that one pixel covers), `o.even` (the normal without relief), `o.sides` (the thing's three sides in the world, along which `within` counts), `o.to_sun` and `o.sunlight` (with the shadows taken off), `o.time`, `o.seed`, `o.level`, `o.tells`, eight numbers that the game puts into `p.tells`, and `o.mark`, the number that `mark` left at this place of a `kit.ground`.
- It gives back `o` with other values in `color`, `rough`, `metal`, `normal`, `high` (metres that it stands out: relief without working out a slope), `open` (light from everywhere, 0 to 1), `glow` (light of its own) and `soft` (light wanders in it, as in snow). Lamps, shadows, mirrors and haze then do with it what they do with everything.
- **Water and ice that one looks through:** a thing with `own: .Some(n), clear: true` is drawn after all that is solid, and its surface can ask what lies behind it. `let b = behind(o, normal, 1.33);` looks through it where its normal is `normal`, bent as by water (1.31 ice, 1.0 not at all): `b.color` is the light from there, `b.deep` how many metres of it lie between, `b.place` where that is in the world, `b.thick` how many metres of the thing itself the way goes through, 1000 where its shape has no other side. Give the light back in `through`, tinted by the depth: `out.through = b.color * exp(-b.deep * vec3f(1.5, 0.45, 0.3));`. If you say nothing, `through` is what stands straight behind. `clear` says how much of it is looked through, 1 all, 0 none, and the rest is paint in `color`: foam is `clear` 0 and white, ice that turns blue with depth is blue paint and less `clear` the deeper it is. A whole one: [Water And Ice You Look Through](https://github.com/dnh33/bloodwick/blob/main/docs/examples/clear-water.blood).
  - It throws a shadow like any thing: `casts: false` for water, or its bed lies in the dark.
  - Behind it one sees solid things, figures, hair, the sky and the sea. Glass, signs, smoke, flames and other clear things are missing there: of several, one behind another, only the nearest is drawn. Don't put a flame behind ice yet.
  - It may stand in the sea of `p.sea`, as a floe does: it has a waterline, and what is under water is seen through the water.
  - `b.deep` goes on to whatever stands behind, not only to the far side of the thing itself. For a block in the open take `min(b.deep, b.thick)`. `b.thick` is measured in the picture, so it is a little wrong where a block has hollows behind its front. With several clear things one behind another it ends at the nearest far side of them all. Only a game whose surface asks for it pays for measuring it.
  - What the picture doesn't show can't be seen through it either, such as the back of a stone that stands in the water: there the ground beside it goes on.
  - In a room's mirror, a polished floor and the small pictures of `.views` it is a solid thing of `color`: there `o.clear` is 0 from the start, so write `out.clear = o.clear * ..`. `coat`, `frost`, `covering`, marks and `screen` don't show on it. A model's glass and hair stay glass and hair.
  - **Light inside it:** `let w = way_inside(o, normal, 1.31); let l = lit_within(o, w, deep, swallow);` works out what lamps and the sun send along that way. A lamp may stand before the thing, behind it or in it; its reach has to come as far as the surface one looks at, so give one that stands deep in the ice enough. The sun shines through a thing only with `casts: false`, or the thing lies in its own shadow: put a lamp where it should glow. `swallow` is what red, green and blue lose in a metre. `l.haze` is the light that a thing throws to the eye which throws 1 aside in each metre, `lit_at(l, far)` the light so many metres in, `l.flows` which way it goes. `from_around(o, normal)` is the light from everywhere, `along_own(o, w)` the way as the thing itself has it. They are there as soon as the text says `lit_within(`, and work on solid things too. What lies in a clear thing throws its lamp's shadow in it, if the lamp has `casts`.
  - A picture with any copies the light and the depth of the whole picture once, however many there are, and has room for the copies. How long that takes hasn't been measured on a card.
- Begin the names of its helpers with `my_`, so that none is ever the engine's. What is finer than `o.pixel` has to fade out, or it flickers. No `discard`, no `dpdx` and no `textureSample` in it: they aren't allowed at that place. It changes how a surface looks and not its outline.
- `orc check` and `orc see` name the line of a mistake in it. It costs only where such a thing is seen, and a game without the text has the same shaders as before.
- The text comes from the game's program alone, before there is a page or another player. So never build it out of anything else. What a page may change goes through "Values that a page sets" and from there into `p.tells`.
- Not on figures (`p.actor`).

**Many small round things:** a `p.ball` has 224, 960 or 2,208 triangles on low, medium and high. For a hundred apples put `kit.ball_mesh(10)` into `meshes` and draw it as `.Own(0)`: 80 triangles each.

**Ice:** `kit.ICE` is a surface like those above, ready made. Put it before the game's own text, `fn surface() -> str { "${kit.ICE}$SURFACE" }`, and say in `surface`: `var i = glacier_ice(); i.thick = 2.0; return ice(o, i);`. Call `ice` in one place only, or the program gets that much longer to make.
- **A wall is a solid thing,** `own: .Some(n)` and nothing else: `thick` says how much ice lies behind it. Lamps and marks are on it as on any wall. **A block, a sheet or an icicle** has `clear: true, casts: false` too: then its thickness is measured, and one sees through it what lies frozen in it or stands behind.
- **What it is like:** `swallow` what makes it blue, per metre (more: a deep blue after a hand's breadth), `haze`, `clouds`, `bubbles`, `cracks`, `dirt` what is in it, `hollow` how wide the hollows are in metres and `hollows` how deep, `wet`, `rime` the white crust, `thin` 0 to 1 how near a thin edge this place is. All may change from place to place by `o.place`, `o.within` or `o.uv`.
- **Light makes it.** In the dark it is nearly black. Put a lamp into the ice behind the wall, 1 to 2 m deep and without `casts`: that is daylight that comes down through a glacier. One behind a block, or a lantern on the ground, glows through it. A white lamp keeps it blue; a yellow one makes thin ice green.
- **A mesh of your own wears it as it is,** also one that changes while the game runs: everything in the ice is worked out from `o.within`, so nothing has to be laid on it. Large hollows belong into the mesh: `kit.hollow_at(x, y, seed)` gives how high the wall stands there and how near a ridge that is. Hand the second on with `m.uv(corner, near, 0.0)` and say `i.thin = 0.8 * o.uv.x;`.
- **What it can't do:** behind clear ice no flame, smoke, glass, sign or other clear thing is seen, so an icicle before a block hides it. Rough ice blurs only a little what stands behind it. In mirrors, polished floors and small pictures a block is solid ice, `thick` deep. Water that runs over it isn't in it. On the lowest level there are no bubbles and no cracks. It hasn't been timed on a card.
- A whole cave: [Blue Ice](https://github.com/dnh33/bloodwick/blob/main/docs/examples/blue-ice.blood).

**What it is made of:** `stuff` on a thing, or `p.of(.Stone)` right after `p.box(..)` and the like: `Stone`, `Brick`, `Tile`, `Wood`, `Metal`, `Rust`, `Sand`, `Earth`, `Grass`, `Snow`, `Cloth`, `Limestone` (pale and even, for paving and columns; also by the name sandstone), `Leaves` (treetops, bushes, hedges: green all round, while `Grass` is ground, green on top and earth on its sides). Cracks, joints, boards and scratches are worked out in metres; `color` stays the colour. In a model the material's name does it: anything with `stone`, `brick`, `wood`, `rust`, `steel` and so on in it, as long as the material has no pictures. A word in the name that begins with `skin` or `wax` lets light into it, and one with `hair` along its strands, with pictures or without; these are only for models. `eyeball` is told apart too (`Stuff.Eye`) and drawn like plain paint so far. On the low level the finest layers and the relief are left out. A `match` over `kit.Stuff` should have a line `_ => ..`: later versions bring more names.

`Limestone` and `Leaves` are more than that: the engine brings real pictures of them, made with Bloodshot, and lays them on every box, ball, column, own shape and material of that name, two metres and one metre large, without a seam. There is nothing to load or to name. Equal things side by side show the same spots; `seed: 1`, `seed: 2` and so on give each another part of the picture, so keep the number with the thing. `p.pictured = false` brings the worked-out patterns back.

**Plants:** a hedge that is only a box with a pattern has the outline of a box. Make a rough body and grow leaves on it, both in `meshes`: `let body = ..` and `kit.leaves_on(body, kit.Leaf { long: 0.25, many: 60.0 }, 7)`. Draw the body with `stuff: .Leaves` in a dark green, the leaves at the same place with `stuff: .Leaves`, `thin: true`, `color: kit.rgb(0xFFFFFF)` and `casts: false`: the body throws the shadow, and the sun shines through the leaves. `kit.ivy_along(mut m, path, out, leaf, seed)` grows ivy along a wall, `kit.tuft(..)` grass in a joint or on a meadow. A leaf is two triangles (`fine: true` makes it four, rounder, for what stands right in front of the camera), and one call grows at most 200,000 of them. So make a second mesh for what is far away, with leaves twice as long and a fifth as many, and leave out what is behind the camera.

**Old stone:** `stuff: .Limestone` with `old: true` (or `p.old()` after `p.of(.Limestone)`) is pale stone that has stood outside for long, with rain streaks, lichen, dirt in its corners and moss on what looks up. Without `old` it is the same stone, kept clean.

**A corner's own colour:** `m.painted(at, normal, kit.rgb(0x4F7233).light())` instead of `m.corner(at, normal)`; it is multiplied with the thing's `color`.

**A helper for an own shape** is a `fn` beside the one that builds it, not a closure in a `let`, which cannot use the local values of the function around it: `priv fn at(first: u32, wide: u64, row: u64, col: u64) -> u32 { first + (row * wide + col).to_u32() }`, called as `m.join(at(first, wide, r, c), ..)`. More in `../docs/blood.md`, point 14.

**Which mesh is which:** `.Own(3)` is the fourth in `meshes`: its number is its place. New ones go to the end, because one put in the middle moves all others. There may be hundreds, and one with nothing in it does no harm: it isn't drawn. What costs time is how many different ones are in one picture, for each is a draw of its own, and how many triangles they have.

**Water:** `p.sea = .Some(kit.Sea { level: -1.0 })` is a sea up to the horizon, with waves, foam where something stands in it, the sky and the sun on it. `clear` says how far down one sees the ground. It is only a picture: whoever falls in is the game's business.

**Speed:** played in the page without a `?level=`, a game is drawn as on `high`, and the kit works its light out smaller while pictures come too late, and larger again when there is room (`pace.blood`). It changes only the picture, never the game. Whoever puts `?level=low`, `medium` or `high` into the address gets that and nothing else, and so do the tools. P shows how many pictures a second there are, and `?pace` in the address shows it from the start.

**Pictures settle:** one is worked out together with those before it, so what stands still gets smooth and sharp within a moment. `p.cut`, another number than before, says that this is another place, and nothing of the picture before is kept.

**Effort:** `p.effort` says how much work goes into a picture, from 0 to 3, whatever the level; left alone, the level says it. `p.sharp` is the share of the screen's size that the light is worked out in, 0.5 to 1.

**Mirrors:** smooth metal and glass mirror the sky with its clouds or nebula and the ground's colour. They don't mirror other things, except in a room or in a polished floor.

**A room:** `p.room = .Some(kit.Room { low, high, middle })` for a closed room: what is smooth in it mirrors the room and not the sky, and from `effort` 1 on its walls give light back to what is near them. `low` and `high` are two of its corners, `middle` is where the mirror stands that sees all of it, with nothing very near.

**A polished floor:** `p.polish = .Some(kit.Polish { level: 0.0 })` lets a flat floor at that height mirror what stands on it, as marble, lacquer or a wet stone does. The floor itself is a thing as always, and its `rough` says how clear the mirror is: from 0.05, nearly glass, over 0.15, waxed stone, to 0.4, only a shimmer; what is higher above the floor is softer. `much` (1) weakens it. One level in a picture, level ground only, and only while the camera is above it. Glass and the sea are not in it, and nothing below the floor is. It draws what stands in view once more, at half the light's size, so take it for a room and not for a town. `wet` lays water on it, also on a floor of rough stone that mirrors nothing by itself: 0.3 is damp stone with a few puddles, 0.45 a cellar after rain, 1 all under water. Puddles mirror sharply and the damp stone round them softly and darker. The water stands where the floor stands still in the world, a few steps wide, and steps and slopes beside it stay dry. Without `polish` nothing is worked out and no memory is taken.

**Where things touch:** the shadow of a flame has some millimetres to a dot, so under a finger, a book or a bead a thin strip of light stays and they seem to float. `p.touch = 1.0` closes it: each lit place looks a few centimetres towards the flames that throw shadows, and towards the sun, through what the picture shows. So it knows nothing of what the camera doesn't see, and from afar, where all of it would lie within a dot or two, it does nothing. It costs eight looks into the depth for each such flame. A `closeup` is for a whole face; both go together.

**A clear layer:** `coat: 1.0` on a Thing lays a clear skin over it that shines by itself, whatever lies below: a wet stone, lacquer, glaze, sweat on skin. The paint below stays as rough as it is. `coat_rough` says how smooth the layer is: 0.05 water, 0.3 old varnish. A wet stone is also darker, and that is the game's to say in its `color`. Each is taken in fifteenths. It costs a second mirror on every shape of which one has such a layer, so a box with one makes all boxes of the picture dearer and a model of its own only itself. Mirrors show the thing without it. Not on glass, on ribbons as thin as hair, or on the figures of `p.actor`: there it does nothing.

**Frost:** `frost: 0.6` on a Thing lets ice crystals grow over it, for a cold window, a pipe, a handle: 0.3 is the first stars, 0.6 most of them grown together with gaps to look through, 1 white all over. The number may rise and fall while the game runs, and the same crystals grow and melt. On glass the ice hides what is behind it and glows when the sun stands behind the pane. The crystals are a hand wide, in metres as the thing stands in the world, so one looks closely at a window and from afar sees only white stars. Give things that are alike another `seed` each, or they have the same crystals. Things without frost cost little more beside frosted ones of their shape, and a game without any pays nothing. On `low` only the large stars are drawn. Mirrors show the thing without it, and it does nothing on ribbons as thin as hair or on the figures of `p.actor`.

**A face that creases and flushes:** `bends` alone moves a face like rubber. `creases: 1.0` on its Thing lets the skin fold where the shapes press it together, a snarl over the nose and a fright across the brow, and go pale where it is stretched; the engine works out of the shapes where that is, so nobody has to say when. `flush: 1.0` brings blood into it, 1 blushing or raging, -1 drained. The folds themselves are a picture that the model brings, and one command draws it out of the model's own shapes: `node engine/art/creases.mjs assets/head.glb` (`docs/looks.md`, part 2). `flush` works without it, then everywhere alike.
- `left: .Some(kit.side([..]))` gives the half of the model with x above 0 numbers of its own: half a smile, a lid that hangs.
- `kit.Face` does it over time: `kit.face(1.0)`, each step `g.face.follow(shapes, flush)`, in `draw` `p.add(g.face_was.mix(g.face, p.between).on(kit.Thing { shape: .Model(HEAD), at }))`. `late: 0.09` lets one side come that much later: from 0.06 on people feel that something is wrong. `stays[SMILE] = 1.6` keeps a shape where it was that long when less of it is asked for. Blood comes in half a second and takes several to leave.
- It is for a model whose material begins with `skin`, on every level. A shader of its own is made when the first such face comes, so show it in `draw_place`; a game without one pays nothing. Frost hides creases and blood, on that thing and on every other head of the same model in the picture, for they are drawn together: a frosted one among living ones is a model of its own. Mirrors and small views show the face without them, and it does nothing on the figures of `p.actor`.
- A whole one, with a script that makes its head: [A Changing Face](https://github.com/dnh33/bloodwick/blob/main/docs/examples/changing-face.blood).

**Marks that stay:** `p.mark(kit.Mark { at, turn: kit.facing(out), wide: 0.5, high: 0.5, seed })` lays blood, soot (`stain: .Soot`) or scratches (`.Scratches`) on whatever is solid inside its box: a wall, a chest and the cloth over it, the edge between them. `kit.facing` takes the way that the surface looks, such as the `normal` of a hit. On what stands upright blood runs down (`runs`) and soot is drawn upwards; `wet` blood shines and stands out a little, dry blood is dull and brown. With `text` it is writing in that stain: with a finger in blood, with coal, or cut in. The kit keeps no marks: hold them in the game, lay them on in every `draw`, and let the oldest go. `deep` is how far before and behind the surface it takes, so keep it small where somebody may walk through and larger over folds.

For the light their number hardly matters: each pixel looks once, not once for each mark. Drawing them costs by how much of the picture they cover, and marks piled on one another each cost anew, so don't throw a hundred at one spot. The first one brings a step of its own. 4,000 in view are the most, and each letter counts. A game without marks is drawn as before. If a mark comes only later, give the first picture or a `place` one with `much: 0.0`, and its shaders are made behind the loading page. **Limits:** a mark lies in the world, so a thing that moves slides out from under it. The figures of `p.actor` have marks of their own ("Wounds", above) and don't show these; nor do glass, ribbons as thin as hair, screens, small pictures and all mirrors, or a picture whose shorter side is over 4,096 dots (an 8K screen on `high`). A whole one: [The Marked Room](https://github.com/dnh33/bloodwick/blob/main/docs/examples/marks.blood).

**Perfectly even:** everything that is `.Plain` gets a little unevenness, spots and wear by itself, because no paint is quite even. `smooth: true` on a Thing takes that away: for a product, moulded plastic, lacquer, a wall in a clean studio. In a model it is for the materials whose names say no stuff, and for those with a picture of their own, whatever their name: they then show only that. A material called wood that has no picture stays wood. The soft edges of boxes and cylinders stay.

**Truer metal:** `p.true_shine = true` lets rough metal give back all of its light, which makes brass and gold warmer and brighter, and turns relief that is finer than a dot into roughness, so that it doesn't sparkle while one moves. It changes a whole picture a little: look at it before you keep it.

On `low`, where phones begin, none of the three is drawn, and none costs anything.

All three as a small scene: [The Close Light](https://github.com/dnh33/bloodwick/blob/main/docs/examples/close-light.blood).

**A room that is cut open:** to look into a room from outside one leaves out two walls and the ceiling, and then the sun falls in everywhere. Put them back as boxes with `unseen: true, stops_sun: true`: nobody sees them, but the sun, the moon and their shafts in the air come in only where they leave a window. A wall with a window is four boxes round it, and thin boxes are its bars. Let each reach 0.1 m or more into its neighbours and the floor, and stand 0.1 m further out than the cut ends of the walls one sees, or light creeps in along the edges. Lamps pass them, and so does the light that comes from everywhere (`shade`). They cost what any box costs in the shadows of the sun. As a whole small scene: [The Cut-Open Room](https://github.com/dnh33/bloodwick/blob/main/docs/examples/cut-open-room.blood).

**The sun on one product:** the sun's shadows have some 8 mm to a dot and are blurred over 3 cm, which is right for a hall and washes a wire, a handle or a lace away. `p.sun_closeup = .Some(kit.Closeup { at, radius })` gives one place a shadow picture of its own: at a radius of 0.6 m it has 1.2 mm to a dot on `high`, 1.9 on `medium` and 3.1 on `low`. A shadow is then sharp where a thing stands on another and softer the farther away it is, as real sunlight does it. Make the radius hold the thing and its shadow, and no more: half the radius is twice as fine. Around it the usual shadows go on without a seam. It is one picture's worth of shadow drawing on every level, and nothing in a game that doesn't ask. As a whole small scene: [The Sunlit Basket](https://github.com/dnh33/bloodwick/blob/main/docs/examples/sunlit-basket.blood).

**Ground that keeps what happens to it:** `kit.ground(wide, deep, across, along)` is a field of heights in metres with up to 512 by 512 corners, for snow, mud or sand that is trodden down, a grave that is dug, a floor that sinks. Keep it in the game's state. `set(column, row, high)` with `corner(column, row)` shapes it at the start, `press(x, z, radius, to)` leaves a print, `raise` heaps or digs, `change(x, z, radius) { (high: f32, much: f32) -> f32 => .. }` is for a rule of your own, and `fill(fresh, by, rows)` in every step brings it back little by little. `height(x, z)` and `up(x, z)` say how one stands on it. Draw it with `p.ground(g.snow, kit.Thing { shape: .Plane, at, color, rough, stuff: .Snow })`: sun, lamps and mirrors take it as any other thing, and a surface of your own goes on it too.
- The heights stay on the graphics card, and only rows that changed are sent again: a print is some kilobytes, and ground that nobody touches costs next to nothing. Its first picture costs a pause (about 0.14 s for 512 by 512), so show it from the start.
- A print shows if it is wider than two gaps between corners: 256 by 256 on 12 m has one every 5 cm. One picture takes several, so for more ground lay them side by side, or a fine one where one walks and an own shape beyond it.
- It is `2 * across * along` triangles, drawn once more for shadows: 256 by 256 for a computer, 128 by 128 for a phone.
- Each corner can keep a second number that no height shows: how trodden it is, how wet, how burnt. `g.snow.mark(x, z, radius) { (was: f32, much: f32) -> f32 => was.max(much) }` sets it, `mark_at(column, row)` reads it, `fade(by, rows)` lets it go, and a surface of the game's own finds it as `o.mark`. It costs 4 bytes a corner more, from the first mark on.
- It stands still for whatever smooths movement: for what moves all the time take a liquid.
- As a small scene: [Tracks](https://github.com/dnh33/bloodwick/blob/main/docs/examples/tracks.blood).

**A liquid that gives way:** `kit.liquid(wide, deep, across, along)` is a surface in metres with so many corners each way (4 to 128), for a basin, a puddle of oil, a wall of something dark. Keep it in the game, call `l.step()` once each `step`, and stir it: `l.push(x, z, radius, hard)` for a drop or a blow, `l.press(x, z, radius, down)` for as long as something is held in it. `quick` says how fast its waves run, `thick` how soon they die, `smooth` and `most` how fine and how high they may be. Draw it with `p.liquid(l, thing)`: `thing` says where, how it is turned, its colour and `rough`; the shape in it is not used. `l.height(x, z)` is for whatever swims, and `l.is_still()` says that nothing moves any more: then a step costs nothing. It is worked out in the game and not on the graphics card, so it is the same on every computer and a play can test it. 48 by 48 corners do for a basin and 72 by 72 for a wall; each corner is 64 bytes sent for every picture.

Both together, as a whole small game: [The Still Room](https://github.com/dnh33/bloodwick/blob/main/docs/examples/still-room.blood).

**Lamps:** what glows lights what is near it, by itself, so a gate, a flame or a lamp in a model needs nothing more. The light grows with the size of what glows: a small lantern that is to light the ground needs a lamp beside it. `p.lamp(at, color, reach, bright)` is for light without a body; reach in metres. With `bright` 1 its light has half its greatest strength 2.5 m away, with 2 at 3.6 m and with 4 at 5 m; it ends at `reach`, so make that at least twice as far. In a figure's hand it is `p.lamp_on(g.man, "hand.L", kit.Lamp { .. })`, because only the picture knows where the hand is; its `at` is by the same axes as in `p.hangs`. Put it 0.2 m further out from the body than the lantern, or the outer side of the arm stays dark. The sixteen lights that count most for what the camera sees are used, twelve on the medium level and four on low. `p.lamp` throws no shadow. A lamp with `casts` does, and many may: `p.lamps.push(kit.Lamp { at, color, reach: 5.0, bright: 1.5, casts: true })` for the lanterns along a wall, up to two on low, eight on medium and twelve on high, as far as there are places for lamps. Their shadows have an edge that is equally sharp everywhere, and nothing nearer to the lamp than its `clear`, 0.12 m, throws one: its own bulb, glass and frame. For the shadows of a lantern's bars, make it smaller than the way to them, such as 0.05. A flame's shadows are softer the further they fall from what throws them, so keep it for what the player holds or stands before: `p.flame(at, color, reach, bright, 0.02)`, where the last number is how large the flame is, in metres; the ones that count most throw shadows: one on low, two on medium, three on high and four with `effort` 3. **A torch or a headlamp** is a lamp with an `aim`: `kit.Lamp { at: eye, aim: p.camera.ahead, cone: 40.0, soft: 0.6, reach: 20.0, bright: 4.0, color, casts: true }` lights only a cone, `cone` degrees wide from edge to edge, and `soft` is the part of it that the edge takes to fade: 0.05 a hard spot, 1 strongest in the middle and gone at the edge. It goes with `casts`, with a `flame`, in smoky air, where the beam shows, and in a figure's hand, where `aim` turns with the hand. Its shadows cost less than those of a lamp that shines all around: only the sides it shines on are drawn. For a lamp on the player's own head put it a little above the eye and beside it, or every shadow hides behind what throws it. Figures throw a shadow by a flame only with `p.figures_by_flame = true`, for each is drawn once more for every side of the flame that sees it; by a lamp with `casts` they always do. With a film (below) there are 6, 8, 12 and 16 lamps by `effort`, and each is as strong near it as a real one. Where the shadows have to be fine, on a face or a hand, say so: `p.closeup = .Some(kit.Closeup { at, radius: 0.16 })` gives the two strongest flames a shadow picture of just that place (one on medium, none on low), so that a nose throws its shadow on the cheek. The player's own shadow, or that of somebody who isn't there: add the body with `unseen: true`, and `p.shades.push(kit.Shade { from: hearth, at: middle_of_it, radius: 1.1, deep: 0.6 })`. Nobody sees the body and no other lamp's shadow knows it; `at` and `radius` are a ball around it, and the flame has to be outside of it. The body can be a plain one, for only its outline counts. With `spares: 0.95` the player's own hands, nearer than that to the eye, don't get darker. Two of these at most, on every level.

**Every lamp in a room:** `.every_lamp()` in `about` lets all lamps, flames and glowing things light what is near them, not only the four to sixteen that count most: 256 on high and medium, 96 on low, those included. For a restaurant, a church full of candles, a street at night. Nothing comes or goes as the camera turns, and a lamp looks the same to the bit whether it is one of those that count or not. Each point works out only the lamps that reach it, so what it costs goes by how many reach one place and not by how many there are: give each a short `reach`, 2 to 4 m in a room. Where more than 56 reach one place (32 on medium, 12 on low) they end a little earlier there, and `orc see` says so; for a cluster of candles take one lamp for five of them. One with a `cone` only counts where it shines. Shadows and light in the air are still only for those that count most, so let a lamp on a table shine up past its flat: `aim: kit.UP, cone: 220.0`. `p.every_lamp = false` leaves it out of one picture. Lamps that hold still, or move less than 5 cm, cost the processor almost nothing. The card's programs get a little longer (about 3,000 characters), and only in a game that says it. Example: [lamp-lit-restaurant.blood](https://github.com/dnh33/bloodwick/blob/main/docs/examples/lamp-lit-restaurant.blood).

**Fire:** `p.fire(seed, name, at, kit.Fire { wide, deep, high })` is a flame with depth, from a candle (`wild: 0.0`) to a hall that burns; `strength` lets it sink or leap up, `leans` draws its tip aside. Give it a `p.flame` for the light and the shadows.

**Sparks, smoke, dust, trails:** `p.burst`, `p.stream`, `p.trail`, `p.ring`, `p.motes`, and `p.debris` for thousands of tumbling pieces of one shape, all in `effects.blood`. They are worked out from an age or from `p.time` and a named seed, so there is nothing to keep, and the rules can't depend on them.

**Writing in the world:** `p.sign(kit.Sign { at, turn, wide: 0.6, high: 0.2, color: kit.rgb(0xE6F5FF), back: .Some(kit.rgb(0x0B1520)), glow: 1.2, text: "101.3 kPa" })` shines by itself, for gauges and screens. With `lit: true` it is ink, paint or carving: it takes the light of the place, shadows of lamps included, so `color: kit.rgb(0x140A06), lit: true` is writing on a wall that only the candle shows. At rest (`Turn {}`) it stands upright facing `+z`, with right along `+x`; set `at` a few millimetres in front of its wall. What stands before it hides it. Every letter is equally wide, so numbers that change don't jitter. `size: 0.0` fits the text inside `wide` and `high`. Printable ASCII (32..126), newlines and `°` are drawn; any other letter shows as `?`. It isn't in the font of `about`. More than 16,000 letters and panels in one picture are too many and stop the game. A sign below the sea's surface is drawn over the water without its colour, and polished floors don't mirror signs.

**Smoke and dust:** `p.air = kit.Air { thick: 0.02 }` is air that light shows in, around lamps and as shafts of the sun. `thick` is the share of light that a metre takes: 0.02 a clean room, 0.1 smoke. Light shows in it up to 9 m from the eye. In a nave or a long hall set `reach` to its length, such as 32.0, and the shafts of the far windows are there, too; near light gets a little coarser, and where the sun shines further maps of its shadows may have to be drawn, which costs time. `ahead`, `uneven` and `shafts` are in `picture.blood`.

**Smoke that curls, fog that lies:** `p.smoke(g.seed, "wick", wick, kit.Smoke { age: seconds })` rises from `wick` as a still thread, then folds and rolls. As it stands it is the smoke of a candle that has just gone out: let `strength` sink to 0 when the wick is cold. A damp fire is `kit.Smoke { wide: 0.25, spreads: 0.9, high: 2.2, thick: 5.0, rises: 0.5 }`. `p.fog(g.seed, "floor", at, kit.vec3(4.0, 0.5, 4.0), kit.Fog { thick: 1.5 })` fills a box that stands on `at`, thickest at the ground and torn at the top and the sides. The lamps and flames that count most in the picture (four to sixteen, also with `.every_lamp()`) light them from where they stand, brightest when one looks through them towards it, and shadows cut into them; in the dark nobody sees them. The nearest 24 of a picture count. Fire, sparks and puffs behind them or within them are dimmed as they should be, reckoned for each one as a whole. In a closed place set `p.room`, or the sun shines into fog that is farther away than its shadows reach. What a large one costs goes by how much of the screen it covers, so one fog for the whole floor and not ten. They don't show in mirrors, polished floors and the small pictures of `.views`, and they throw no shadow. Small puffs that fly by the hundred are `p.burst` and `p.stream`. As a small scene: [Candle Smoke](https://github.com/dnh33/bloodwick/blob/main/docs/examples/candle-smoke.blood).

**Film:** a picture begins without one. `p.film = kit.Film { focus: 1.5, open: 0.3, grain: 0.3 }` develops it as film: the tone curve AgX in place of the kit's own, a little of every light strays in the glass, and lamps fall off as real ones do, so `exposure` and the lamps want setting anew. `focus` is where it is sharp, in metres (0: what is in the middle of the picture), `open` how much else is soft, `shutter` how much what moves is drawn out, both from `effort` 1 on. What is nearer than `focus` stays readable, as a player needs his hands; for a scene `glass: 1.0` makes it a true lens, before which near things melt away, too. As a small scene with a focus that is pulled: [The Short Film](https://github.com/dnh33/bloodwick/blob/main/docs/examples/short-film.blood). `corners`, `fringe`, `grain`, `colour`, `hard` and the two tints are in `picture.blood`.

**Light and air:** `sun` (where it stands), `sun_color`, `sky` (straight up), `horizon`, `shade` (how much light comes from everywhere: 0.15 in space, 0.45 on a clear day, 0.8 under clouds), `haze`, `clouds`, `exposure`, `bloom`, `vivid` (1: darker darks and fuller colours; a film has its own curve and leaves it out), and mist that lies low: `mist`, `mist_level`, `mist_high`. Below `mist_level` it gets thicker still, up to 20 times: put the level on the lowest ground one sees. In space: `stars: 1.0`, `nebula: 0.7` with `nebula_color`, dark `sky` and `horizon`. A night on the ground: `shade: 0.3`, `sun_color` 0x4A5F8C as the moon, `sky` 0x060A18, `horizon` 0x141D33, `stars: 0.7`, and lamps for what matters.
