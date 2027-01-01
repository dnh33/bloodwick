# What a game exports

The start page, `orc see`, `orc play` and `orc check` can run any game that exports these functions. Contract version **1**. This file is the one place where it is written down.

**The game never sees a clock.** The host calls `orc_step` sixty times for each second of game time, and drawing changes nothing. So the same seed and the same input give the same numbers and the same picture.

A game is one WebAssembly module without imports:

```sh
blood build game --release --emit cdylib --target wasm32-unknown-unknown -o game.wasm    # orc does this for you
```

Blood drops the `@export`s of a fetched package, so they stand in a small entry file in the game's own package, `game/web.blood`. `orc new` brings it.

## How the calls work

- `h` is the game: a `std.hot` box, `u64` in Blood and `BigInt` in JavaScript.
- A slice is two arguments: where it begins and how many items it has.
- A function with `out` returns the full length. If that is more than `out` holds, nothing was written and nothing was used up; the host calls again with more room.
- A trap (overflow, a bad index) ends the game. The tools report the step and the input that led to it.

## Every game has these

| Export | What |
|---|---|
| `orc_abi() -> u32` | `1`, the version of this contract |
| `orc_about(out: [u8]) -> u32` | JSON, see below: the game's name, its actions and what the mouse does |
| `orc_new(seed: u64, level: u32) -> u64` | A new game. `level` is the picture quality: 0 low, 1 medium, 2 high |
| `orc_step(h, held: u32, look_x: f32, look_y: f32, point_x: f32, point_y: f32, wheel: f32)` | One step of 1/60 second |
| `orc_draw(h, width: u32, height: u32, between: f32)` | Writes the commands for one picture. `between`, 0 to 1, is how far the screen is from the last step but one to the last one; the tools give 1. Below 0 it asks for a place to get ready: -1 is the first of `places` in `orc_about`, -2 the second. The page draws each behind the loading page, unseen; a picture drawn after it keeps nothing of it |
| `orc_commands(h, out: [u8]) -> u32` | The command stream, with the codes of `commands.blood` in the engine's package `render` |
| `orc_clear(h)` | Empties the stream. The host calls it once it has played it: after a picture, and also without one, at any time from `orc_new` on, so that the graphics card can begin while files are still loading. So what stands in the stream after any call has to be whole commands that can be played by themselves |
| `orc_numbers(h, out: [u8]) -> u32` | What the game says about itself, see below |
| `orc_camera(h, out: [f32]) -> u32` | 11 numbers: eye x y z, ahead x y z (length 1), up x y z, the lens up and down in radians, the near distance. The free camera while one is set |
| `orc_problem(h, out: [u8]) -> u32` | Why the game can't go on, in a sentence. Nothing while it can |
| `orc_free(h)` | Ends the game and gives its memory back |

### Actions

```json
{"name": "Three Moons", "mouse": "none", "actions": [{"name": "thrust", "keys": ["Space", "KeyW"]}, {"name": "restart", "keys": ["KeyR"]}]}
```

- Up to 24 actions. Bit `i` of `held` is on while action `i` is held. A tap shorter than a step is held for one step. What is newly pressed the game finds out itself, from the step before.
- `keys` are the browser's `KeyboardEvent.code`, or `Mouse0`, `Mouse1`, `Mouse2` for the mouse's buttons. The page uses the keys, written plays use the names.
- A gamepad's buttons are keys, too: `PadA`, `PadB`, `PadX`, `PadY`, `PadL1`, `PadR1`, `PadL2`, `PadR2`, `PadL3`, `PadR3`, `PadBack`, `PadStart`, `PadUp`, `PadDown`, `PadLeft`, `PadRight`, and the left stick as `PadStickUp`, `PadStickDown`, `PadStickLeft`, `PadStickRight`. **A game that names none gets them by what its keys usually are**: W A S D the left stick and the D-pad, Space `PadA`, E or R `PadX`, the left mouse button `PadR2`, Enter `PadStart`, an action `restart` on R `PadY`, and so on. No button is on two keys, and two actions on one key share its button. The right stick looks around like the mouse, or moves the point. Only pads that the browser knows as `standard` count.
- **The player may change them.** F1 opens the settings on the usual page, and on a pad `PadBack`, or `PadStart` if the game leaves it free. The changes are kept in the visitor's browser under `orc keys` and the game's `name`, by the names of the actions. Escape, F1, F5, F9, F11 and F12 can't be taken, M, P and `PadBack` only when the game has them.
- **Held or pressed once:** the settings have a row for each of the actions `crouch`, `run`, and `lean_left` with `lean_right` that a game has. With "Pressing once" the bit of the action stays on until the next press. A jump or a run also ends crouching and leaning, standing still ends running, and `restart`, `again`, `new` or a game that goes from another state back to `playing` ends all. The game sees only held keys, so its rules, plays and a game for two know nothing of it. With `lean_left` and `lean_right` on Q and E, a gamepad has them on `PadL1` and `PadR1`, and Shift on `PadL3`.
- `{key NAME}` in a text of `orc_words` becomes the key or button that this action has now: `Press {key jump}` says `Press Space`, or `Press A` once a gamepad was used. `{key settings}` is what opens the settings.
- `mouse`: `none`; `look`, then the page takes the mouse and `look_x`, `look_y` are the radians it turned in this step, right and up; `point`, then `point_x`, `point_y` are where it is, -1 to 1, right and up.
- `"even": true` beside `point`: `point_x` has the same measure as `point_y`, halves of the picture's height, so in a window 16 to 9 it goes from -1.78 to 1.78. A finger that points is counted the same way. Without the entry nothing changes.
- `"places": ["cellar", ..]`: places to get ready. Behind the loading page the page asks `orc_draw` for each (see there), twice: first only so that the card makes their drawing programs side by side, then for real. Afterwards `window.orcLate` lists every program that a picture still had to wait for, `{ pipeline, shader, characters }`, and the console says each. A program that comes with a picture which doesn't draw with it is made behind the game, one after the other, and isn't in the list. Only `orc see --late` lists it when it is drawn with less than 20 seconds of play after it was asked for, with `behind: true`. A place with the name of a part in `later` isn't drawn behind the loading page; its programs are made beside the game. In a browser that can do that, no picture waits for a program whose shader says in its first lines what to do until it is made: `// until 648 is made: 636 without 646` names the program that draws the same things in its place (several with `or`, the first that is there counts), and the groups that only the new one reads rightly, for which the last group set before in the same slot stands in. With `unless 682` behind it the line doesn't count once program 682 is there; of several lines the first that helps is taken, and without one the picture waits; `// until 659 is made: nothing` leaves the drawing out. The list then has `meanwhile`: `like another` or `left out`. A program without such a line is waited for. Without the entry nothing changes.
- `"later": [{"part": "chapel", "files": ["bell.glb", "toll.wav"]}, ..]`: parts that may come while one plays, in the order in which they are wanted, with the files of their models and sounds, named as `orc_want` names files. See "Parts that come later".
- `"font": "NAME.ttf"`: the letters for the texts of `orc_words`, a .ttf below `assets/`, named as `orc_want` names files. The page has it before the first picture, or begins with its own letters when it doesn't come. Its own also stand in for signs that the file hasn't. Without the entry nothing changes.
- `wheel` is in notches, up is positive.
- Starting again is an action of the game, so that a written play can test it.
- `"saves": "three-moons"`: the game keeps something between two visits, under this name: 1 to 64 small letters, digits and `-`. It then has `orc_save` and `orc_load`, see "Saves". Without the entry nothing is kept, and the page never looks for a save.
- `"seats": 4`: so many can play it at once, 2 to 16, see "Many players". It then has `orc_many`. Without the entry it is for one, or for two by `orc_two`.
- `"link": true` beside `saves`: the player can take their progress along as a link, see "Saves". Without the entry nothing changes, and such a link is passed over.

### Numbers

One `name value` a line, always in the same order:

```
state playing
score 3
ship.x 12.5
```

- The first line is `state`, one of `playing`, `won`, `lost`, `menu`.
- Names are letters, digits, `_` and `.`. Values are numbers with at most four decimals, never with an exponent, or `true`, `false` or one word.
- A number that is infinite or none at all goes to `orc_problem`.

### Pictures

The stream's shaders are WGSL, with the entry points `vs` and `fs`.

## A game may have these

The tools look whether they are there.

| Export | What |
|---|---|
| `orc_auto(h, out: [f32]) -> u32` | What the game's own simple player would do next: 6 numbers, the arguments of `orc_step` in their order. `orc play --auto` hands them to `orc_step` |
| `orc_free_camera(h, x, y, z, to_x, to_y, to_z, lens: f32)` | Draws from there until it is called with `lens` 0. The lens is in radians, up and down, as in `orc_camera`. Only for looking: it never changes the numbers |
| `orc_sharp(h, out: [f32]) -> u32` | How many dots the light of the last picture was worked out for, wide and high: 2 numbers. Only for the page's readout of speed (P, or `?pace` in the address) |
| `orc_took(h, between: f32, work: f32)` | How long pictures really take, told by the page once a picture: milliseconds since the picture before, and milliseconds from handing a picture to the graphics card until it was done (the latest one known, 0 before the first). The game may make its picture cheaper or richer by it, never its numbers. Not told after a pause (a hidden page, or 1500 milliseconds and more between two pictures), and not when the address names a `?level=`. Of the tools only `orc play` calls it, in its second run, to see that the numbers stay the same |
| `orc_drawn(h, out: [u8]) -> u32` | What the last `orc_draw` did with its lights, as JSON, for `orc see` alone: `{"lights": {"all": 23, "used": 16, "room": 16, "casting": 6, "cast": 6}}`. `casting` and `cast` are those that throw shadows. Reading it changes nothing |
| `orc_words(h, out: [u8]) -> u32` | Text and boxes on top of the picture, see below |
| `orc_hands(h, which: u32)` | What somebody plays with now: 0 keys and mouse, 1 fingers, 2 a gamepad. Told before the first picture and whenever it changes, so that the words can say "Tap" instead of "Space". It may change words and pictures, never a number. A game without it keeps its words |
| `orc_calm(h, on: u32)` | 1: the player wants less motion, by the settings or by the system's own wish; 0: no longer. Told before a picture, when it changed. The picture may leave out what shakes, the numbers never follow it: of the tools only `orc play` calls it, in its second run, to see that. Without it the settings have no line for it |
| `orc_turned(h, right: f32, up: f32)` | Before an `orc_draw`: how far the view was turned since the last step, in radians, as `look_x` and `look_y`. For that one picture, so that the view doesn't come a step later than the hand; the next `orc_step` gets it with all the rest. It never changes a number. Without it the view is drawn as the last step left it |
| `orc_lean(h, action: u32, far: f32)` | Before an `orc_step`: a stick pushes the action of this number only so far, 0 to 1, in that step alone. From half its way on the action's bit in `held` is on as well. Not in a game for two. A game without it is only told of `held` |
| `orc_asks(h) -> u32` | After each `orc_step` of a game for one: 1 when that step wants the page to open its settings, else 0. The page opens them once, and again only after a step that gave 0 |
| `orc_want(h, i: u32, out: [u8]) -> u32` | The path of the `i`-th file it needs, below `assets/`; nothing when there are no more. A path that begins with `engine/` is one of the engine's own files: `engine/surfaces/NAME.glb` is a picture of a surface that comes with the package `plain`. It may ask at any time. The page holds the first step and the first picture back until all it asks for at once has been answered and its jobs are done. When nothing at all arrives for 20 seconds, it begins with what is there. A file that fails is asked for again three times. If one that is in the folder still doesn't come before the start, the game doesn't begin: the page loads itself anew once and then says so, with a button |
| `orc_file(h, i: u32, ok: u32, bytes: [u8])` | That file. `ok` is 0 when it didn't come: one that isn't in the folder, one that fails after the start, and any in the tools. In the tools it comes before the next step |
| `orc_job(h, out: [u8]) -> u32` | Work for another thread, one job at a time; nothing when there is none |
| `orc_run_job(job: [u8], out: [u8]) -> u32` | Does it. Called in an instance that knows nothing of the game |
| `orc_job_done(h, result: [u8])` | Its result. In the tools: at once, in order, before the next step |
| `orc_read_model(i: u32, bytes: [u8], out: [u8]) -> u32` | Makes the bytes of a model named in `later`, the `i`-th of `orc_want`, into a result for `orc_job_done`. Called like `orc_run_job` in an instance that knows nothing of the game; the page never gives such a file to `orc_file`, but with `ok` 0 when it doesn't come. A game that names parts in `later` must have it, and `orc_late` |
| `orc_late(h, out: [u8]) -> u32` | JSON: `{"lacks": [{"file": "bell.glb", "things": 3}], "waits": ["chapel"], "gone": ["The model assets/altar.glb didn't come."]}`. `lacks`: later models that the picture of now shows and that aren't here whole, and how many things of each are left out. `waits`: the parts that the player stands in now and that aren't here whole. `gone`: why others never will be there |
| `orc_sounds(out: [u8]) -> u32` | The sounds there are, see below. Needs no running game |
| `orc_sound(i: u32, out: [f32]) -> u32` | The samples of the `i`-th one, a minute at most. Needs no running game: the page calls it in a worker of its own |
| `orc_heard(h, out: [u8]) -> u32` | What the last step asked to be heard. It stays until the next step, and reading it changes nothing |
| `orc_two(h, seed: u64, seat: u32)` | Begins anew as a game for two, and the player here has this seat, 0 or 1. With 2: as one for one again. Models and pictures stay |
| `orc_other(h, held: u32, look_x: f32, look_y: f32)` | Before each `orc_step` of a game for two: what seat 1 presses. `orc_step` gets what seat 0 presses, on both machines. Bit 30 of `held`: that player has left for good |
| `orc_many(h, seed: u64, many: u32, seat: u32)` | Begins anew as a game for so many, 1 to 16, and the player here has this seat, 0 the first. `orc_two` with 2 makes it one for one again. Models and pictures stay |
| `orc_seat(h, which: u32, held: u32, look_x: f32, look_y: f32)` | Before each `orc_step` of a game for many, once for every seat with somebody on it: what is pressed there, the player here among them. A seat that isn't named has nobody in that step. `orc_step`'s own numbers count for nothing then |
| `orc_tell(h, text: [u8])` | Before an `orc_step` of a game for many: something that the house around the game says in that step, UTF-8, 1024 bytes at most. Up to 16 times a step |
| `orc_whole(h, out: [u8]) -> u32` | All of a game for many between two steps, as bytes: the same bytes on every machine that has the same game, whoever looks. Nothing when the game can't give them |
| `orc_from(h, whole: [u8]) -> u32` | Goes on from such bytes, right after `orc_many` with the same seed and as many seats. 1 when it was taken, 0 when they are of no use; then nothing has changed |
| `orc_keep(h) -> u64` | Puts the game by as it is, without its models and pictures, and gives a number for it |
| `orc_back(h, kept: u64)` | Goes on from there. What was put by stays |
| `orc_mark(kept: u64) -> u32` | One number for all that `orc_numbers` tells of it, for every player: two machines compare it |
| `orc_drop(kept: u64)` | Lets go of it. Every number of `orc_keep` has to come here in the end |
| `orc_set(h, which: u32, value: f32) -> u32` | Sets the `which`-th value of `values` in `orc_about`, between two steps. 1 when it was taken, 0 when there is none of that number, when it can't be that, and in a game for two or many. See "Values" |
| `orc_save(h, out: [u8]) -> u32` | What is to be there again at the next visit, see "Saves". Nothing when there is nothing to keep. Reading it changes nothing |
| `orc_load(h, save: [u8]) -> u32` | The same back, once, right after `orc_new`: before the first step, picture, file or question for a file. 1 when it was taken, 0 when it is of no use; then the host frees this game and begins a new one |

A game has all three for sound or none of them. One without is silent. It has both for saves or neither.

It has all six for two players or none of them, and all three for many players or none of them, with both of `orc_whole` and `orc_from` or neither; with those it has `orc_keep`, `orc_back`, `orc_mark` and `orc_drop` as well.

### Two players

Both machines play the same game, step by step, and send each other only what is pressed (`pair.js` beside the page). What the other one presses is guessed until it comes; when the guess was wrong, the game goes back to a step that was put by and plays on from there with the real one. So a step must depend on nothing but the game and the two players' presses, and `orc_step` must not ask who looks: only pictures, numbers and sounds may. `point` and `wheel` are not sent.

The game's own page brings the connection. The engine tells it through `live({ two, .. })`: `two.can`, `two.build` (a text that says which game it is: both need the same), `two.begin({ seed, seat, send, say })`, which gives `{ receive }` for every message of the friend, `two.left()` when the friend is gone, and `two.end()` for a game for one again.

### Many players

The same for up to 16: every machine plays the whole game. For each step there is one list, the same everywhere, that says for each seat what is pressed there or that nobody sits there. The host gives it with `orc_seat` and then calls `orc_step`. So the same seed, the same number of seats and the same lists are the same game, to the bit, whoever looks. Whether somebody sits there may change with any step, and what the game does with an empty seat is its own affair. `Game.stepAll(list, told)` in `game.js` is one such step.

The lists come from a **timekeeper** (`timekeeper.js` of the command), which knows nothing of the game: everybody sends it what is pressed, sixty times a second it closes a step, and all get the same. A press that comes too late counts in the next step. Whoever is silent for three seconds has left; whoever comes with the same secret gets the same seat again; a server may keep it for them for a while (`keeps`). Beside the presses it puts in what the house around the game says (`tells`), such as a lift that opens: only the program that runs the timekeeper can say that, never a player. Once a second each machine tells its `orc_mark`, and one that has another than more than half of them is told that it is `apart`. When no number has more than half, all are told.

**Whoever comes later** needn't play all from the beginning. Every thirty seconds each machine gives `orc_whole` and tells a number for it. When more than half of those who are there have the same number, the timekeeper asks two of them for the bytes, or the only one who is there, lets go of the list before them when both are the same, and gives them to everybody who comes, with what was pressed since. A machine that was `apart` gets the same, once a minute at most, and is `ready` again. Where a game gives no bytes, or more than a megabyte (`large`), the list is kept from its beginning, and whoever comes later plays all of it: about a second for each ten minutes in a small game. Over 24 MB of it nobody is let in any more, and hears why: with 15 who play busily that is after about 45 minutes, with 3 after more than three hours.

The page (`many.js`) plays a little ahead of the list, so that one's own presses show at once, and guesses that the others go on holding what they hold. Where a guess was wrong it goes back to the last step that is sure and plays on from there. How they write to each other stands in `turns.js`.

The game's own page brings the line, a WebSocket or anything else on which all comes in its order: `live({ many, .. })` gives `many.can` (how many at most), `many.build`, `many.begin({ who, send, say })`, which gives `{ receive }` (`say('no', why)`: one isn't in the game, or no longer, and the page should show it), `many.left()` when the line is gone (the game goes on, with the game itself on the other seats), and `many.end()` for a game for one again. A game without a page of its own is joined with `?together` in its address, to the WebSocket `/orc-room` of the server that the page comes from. `orc open --together` is such a server, for this computer alone; the command's folder holds one for the internet too, to put online yourself, and `live({ friends, .. })` or "Play with friends" in the settings needs none: one player's page is the timekeeper and the others have a line straight to it ([docs/many-players.md](https://github.com/dnh33/bloodwick/blob/main/docs/many-players.md), "Without a server" and "Rooms in the internet").

### Parts that come later
A game that names parts in `later` begins without them. What its first picture or a loaded save shows, and the parts that the player stands in there, `orc_want` still names before the first step, and the page waits for them as for every file. The others `orc_want` names once a step was made: a few at a time, what is waited for first, then what the picture lacks. A thing whose model isn't here with all its pictures isn't drawn, and nothing else changes: no number, no sound and no save may depend on it. A sound of a part the page fetches when `orc_want` names it and keeps by itself; `orc_file` then gets `ok` 1 and no bytes. One with `preload` is in no part.

After each step of a game for one the page asks `orc_late`. While `waits` names a part it draws no picture and makes no step, drops what is pressed and turned, and after a second shows `#moment`, "One moment". When nothing new has arrived for 20 seconds, and a file that breaks off at the same place again is nothing new, it gives that part up, notes it and never waits for it again. A game for two or for many never waits.

A file that doesn't come is asked for again after 5, 20 and then every 60 seconds, for about four minutes, and at once while the picture waits for it. One that the site says it doesn't have isn't. After that, or when it can't be read, the page notes it and the game goes on without. While one plays the page hands in one result of a job for each picture.

`window.orcFirst` lists the files that the page waited for, `window.orcLacks` how many things of each model the pictures had to leave out at most, `window.orcLacking` how many models the last one lacked, and `window.orcStood` for how many milliseconds the picture stood still for each part. The tools bring every file before the next step, so their pictures lack nothing, and a file in `gone` is a problem like those of `orc_problem`. Only `orc see --late` lets them come as slowly as on a real line, counted in steps, and fails for each thing left out and each part that is waited for.

### Sound

`orc_sounds` gives JSON, in the order of `orc_sound`: `[{"name": "pass", "loops": false, "vary": 0}]`. A name begins with a small letter and has only small letters, digits, `_` and `-`; each comes once. `vary` is how far the pitch may differ from one time to the next, 0.03 for three hundredths. One that comes from a file has `"file": "rain.wav"`, too: a .wav or .mp3 below `assets/`, named as `orc_want` names files. The host fetches it once the game stands and reads it itself, and `orc_sound` gives nothing for it. A loop from a file may have `"from": 0.12, "long": 55.38`: only that part goes round, both in seconds, `long` 0.2 at least, and the file has a tenth of a second more of the same before and behind it. One that sounds once may have the two as well, `long` 0.01 at least: it is cut out of a file that holds many, which is fetched and unpacked once. `"near": true` is heard past the room, as one's own breath is. `"channel"` is `music`, `speech` or `ambient` for what isn't one of the `effects`, and `"under": 0.35` with it is how much of it is left while somebody speaks, 1 when it isn't there. `"keep": true` is one that is cut off last, `"ears": true` one whose place is heard as two ears hear it, above and behind too, and `"hush": [0.25, 0.5]` makes all others step back to that part at once and come back within so many seconds; those with a `hush` don't hush each other, and they go past the compressor that holds loud things down, so their first moment stays sharp. `"echo": true` is no sound but how a room answers a clap at a metre's distance: its samples are left and right by turns, and it is named in a `room` line only. `"preload": true` is for one that must be ready from the first moment: the page fetches and reads it, or works it out, behind the loading page before the game begins, instead of waiting for the first sound. `"packed": true` is for one with a file of its own, a loop with `from` and `long` too, but no single cut: the page keeps the file as it came, unpacks it when `soon`, `play` or `hold` names it, or behind the loading page if it has `preload` as well, and lets go of what it unpacked about ten seconds after it was last named or heard; one with `preload` stays until its first time, however long that takes. Without the two entries nothing changes. `orc publish` wants a line in the game's CREDITS.md for each sound, model, picture and font in `assets/`. The samples are 32-bit numbers from -1 to 1, 48,000 a second, one channel. A loop has to go on at its beginning without a seam. After the sounds there may be some `{"name": "hit", "wrong": "loop"}`: what the game's `about` asks of a sound and can't be, `loop` (one that goes on made into one that sounds once, or the other way), `own` (one of the game's own retuned), `like` (built on one of the game's own), `close` (`.close` names no sound), `channel` (`.channel` names no sound), `keeps`, `ears` or `hushes` (the same of those), `preload` (`.preload` names no sound) or `hall` (an echo of a room that can't be). The page passes them over, `orc sound` and `orc check` tell them.

`orc_heard` gives one thing a line. The host reads it after every step:

```
play NAME LOUD PITCH            once
play NAME LOUD PITCH X Y Z REACH    at a place in the world, and how far it is heard, in metres, 1 or more
soon NAME                       will be wanted within ten seconds: one that is `packed` is unpacked now. It isn't heard, and for all others it does nothing
hold NAME LOUD PITCH            a loop; it fades out after a step that doesn't hold it. A place may follow, too
play NAME LOUD PITCH X Y Z REACH BEHIND    BEHIND is how much stands between it and the ears, 0 to 1. Also with hold
follow NAME LOUD PITCH X Y Z REACH BEHIND   one that `play` began and that still sounds is from now on like this, the youngest of that
                                name; nothing happens when none sounds. Every form that `play` has
room NAME WET OPEN              the room one is in: an echo, how much of it is heard, 0 to 4, and the highest tone that gets to
                                the ears at all, in Hz. Once a step at most; without it there is no echo
mix CHANNEL LOUD                how loud a whole channel is, 0 to 1: effects, music, speech or ambient. It goes back to 1 after a
                                step that doesn't say it; the last of a step counts
wrong NAME WHY                  number: one of its numbers is infinite or none; play: a loop was played; hold: one that
                                sounds once was held; none: there is no such sound; many: it was one more than a step may ask for;
                                echo: an echo was played or held; room: what was named as a room is none; mix: a channel, and
                                its loudness is infinite or none
```

- `LOUD` is 0 to 1, `PITCH` 0.1 to 4, 1 as made.
- The page passes over a name that doesn't exist and a `wrong` line. The tools call both a fault, and a line that hasn't this form.
- The same name played twice in a step is heard once, the louder one. At most 24 sounds are heard at once; the faintest ends first, and one of the channel `speech` or with `"keep": true` only when all others are gone.
- On an iPhone the sounds are also heard while its switch is on silence, as those of a film are, and music from another app ends then. A muted game leaves both alone.
- The host says when sound may begin: after the first key or click, never in a hidden page, and not while it is muted. Once the game has asked for a sound, M mutes and unmutes, and the page remembers it. In a game that has `KeyM` in one of its actions, M is the game's, and the row "Sound" in the settings is the way to turn it off. Nothing of that comes back to the game. On a live page, `window.orcSound.stats()` counts how many sounds were asked for, started, dropped as late or unavailable. Its `unpacked` is how many bytes of samples are held now and were at most, and `waitedMs` beside the counts of a packed one that is played is the most it ever came late.
- In plays, `sound.NAME` is how often the game asked to begin a sound so far, after combining duplicates in a step and counting each new loop start: it follows `orc_heard`, never the browser's sound device, so plays stay the same on every computer. So no number of the game may begin with `sound.`.

### Saves
UTF-8, at most 200 KiB. The kit writes and reads it (`kit/save.blood`): a head, one `name value` a line, and how many there were:

```
orc-save 1 2
level 3
best 71.25
end 2
```

- `1` is this form and `2` the version in the game's `.saves("three-moons", 2)`. The kit refuses what is cut off, has another form, comes from a newer version or has a name twice.
- `wrong NAME WHY` in place of all that: the game's progress can't be kept as it is. `number`: that number is infinite or none; `name`: a name with other signs than letters, digits, `_` and `.`; `twice`; `many`: more than 4096; `sign`: a text with a line end or a sign that can't be seen; `large`; `about`: `about` has no `.saves`. The host keeps the older save, and the game goes on.
- **A save is never to be trusted.** Whatever it is, the host begins a game: `orc_load` may answer 0 or end in a trap, and then it takes a new instance and never gives it that save.
- The page keeps it in the player's browser (`localStorage`): it looks once a second, and when the page is hidden or left, and writes when something changed. There are two copies, `orc save three-moons a` and `b`, written by turns, each with a number that goes up and a check sum in its first line (`orc-kept 1 NUMBER CRC32`), so a writing that breaks leaves the one before. A copy that isn't whole is passed over. One without that line under `orc save three-moons` is read as it is. Nothing is written for a game that gives nothing, and the older save stays. What was refused lies under `orc save three-moons refused`, the last one only. So does a save with which, twice in a row, the game stopped within its first ten seconds or the page ended in its first picture or step, because it hung or was closed. When the page ends there without that save too, the next visit has it again.
- With `"link": true` the settings have a button that copies the player's progress as a link: the page's address and `#save=` with the save's name and the save, packed with gzip, in base64url, 30,000 signs at most. What stands behind a `#` goes to no server. Whoever opens it is asked whether to look at it (nothing is kept meanwhile), to take it over (their own lies under `orc save three-moons before`, and the settings bring it back; `orc save three-moons linked` marks that what is played came out of a link, and a second link takes the place of that and not of their own; when it has to be put aside, their own is there again), or to play their own game. **It may be written by a stranger:** the page limits what it unpacks to, tries it in a game of its own first, and takes it out of the address before that. `orc_load` has the last word, as with any save.
- Two tabs: the one that kept something last goes on. The other stops, says so, and has a button to go on from there.
- After a fault of the game or a lost graphics card a published page loads itself anew, twice in a row at most, and the game gets its save as at any visit. The count lies in `history.state.orcAgain`: a page of the game's own that writes `history.state` keeps what is there.
- With `?seed=` or `?tool` in the address the page neither reads a save nor writes one.
- A game for two is never kept, and `orc_load` is never called in one. When it ends, the page gives the player's own save to the game for one.
- `orc play` asks for the save once a second and at the end, and gives the last one to new games: whole, and up to twelve times damaged.

### Text and boxes

UTF-8, one thing a line, drawn in this order, later ones on top:

```
box  CORNER X Y W H ROUND RRGGBBAA
text CORNER X Y SIZE RRGGBBAA the words, to the end of the line
```

- `CORNER` is `tl t tr l c r bl b br`: top left, top middle, and so on to bottom right.
- All lengths are in hundredths of the picture's shorter side, never in pixels.
- `X` and `Y` go inwards from that corner or edge; from a middle they go right and down. The same point of the box or text is put there: `tr` puts its top right corner, `c` its middle.
- `SIZE` is the height of the line. Colours are sRGB with alpha.
- The page sets them as plain text, never as HTML.
- The player may have them 1.25 or 1.5 times as large. Each text then grows from its own corner, but only as far as it stays in the picture and clear of the others, and boxes stay as they are. A dark ground behind each text, except a dark one, is there to choose as well. Both are kept under `orc comfort`, for all games of one site.

## Touch

On a phone or a tablet, and on a computer once a finger touches its screen, the page lays controls for two thumbs over the picture (`touch.js` beside the page). They end in the names of the game's actions, so a game's rules never know of them. A computer without a touch screen makes none of it. A key or the mouse takes the controls away, a finger brings them back.

Where each action lies follows from its keys:

| Keys | On a phone |
|---|---|
| W A S D or the arrows, at least left and right or ahead and back | The stick under the left thumb. It stands wherever that thumb comes down on the left side |
| `Mouse0`, else `Space`, else `Enter`, else the first that is left | The large button under the right thumb |
| An action called `restart`, `again`, `new`, `pause`, `menu`, `options`, `settings`, `help` or `quit` | Behind the pause sign, at the upper right |
| All others | Up to seven smaller buttons round the large one; what finds no room goes behind the pause sign |

- With `mouse: look` a finger on the right side turns the view, also one that holds a button there. With `mouse: point` the finger on the picture is the mouse, and its button is held for as long as it lies there; if an action has `Mouse0`, the stick begins only left of the middle 50 hundredths of the height, so that a keypad there can be tapped, but always where it is drawn. With neither, the whole right side is the large button.
- While `state` isn't `playing`, stick and buttons are gone, and a tap anywhere is the action `begin`, or `Mouse0`'s, or the large button's.
- Where that guess isn't the best one, `about` says it: `"thumbs": [{"action": "go", "place": "main", "says": "Boost"}]`. `place` is `main`, `side`, `menu`, `left`, `right`, `ahead`, `back` or `nowhere`; `says` is the word on the button, the action's name without it. In the kit that is `.thumb("go", .Main, "Boost")`.
- Behind the pause sign the game stands still. There is "Go on", what lies in the menu, the sound, and the settings with larger words, less motion and how loud each kind of sound is.
- A phone held upright shows a card that asks to turn it, and meanwhile neither the game nor its sound goes on and nothing is drawn. An Android phone can be turned by a button there and fills its screen with the first touch; an iPhone lets no page do either. After that, and after the page was hidden, the game waits for a touch.
- Words at `bl`, `br` and `tr` are moved inwards, past the thumbs and the pause sign, and all words keep clear of the camera's hole. `t`, `b` and the middles stay where they are, so a wide box at `b` can come under a thumb: look with `orc see --phone`.
- The controls lie over the words. A page of the game's own that lets them be should keep its own buttons out of the lower corners.

## A page of the game's own

The loading page fills the game's logo with colour from below, as far as the loading has really got: `assets/page/logo.svg`, or `logo.webp` or `logo.png` there (the first of the three that lies there), on nearly black ground. It is shown in grey first, so give it the colours that it has in the end. Keep it below 100 KB, for it is seen before everything else, and write its letters as outlines: an SVG picture can't load a font. One that is about three times as wide as high fills the screen best. Without a logo the game's name stands there in the same way. A page of the game's own can change the ground and more from its style sheet, by `#loading`.

If the game has `assets/page/page.js`, the usual page leaves the words and signs to it. It is a module whose default export is an async function. It gets `{ tool, canvas, params, phone }`: whether `orc` runs the page, the canvas, what stands in the address, and whether the first pointer is a finger (`?touch=1` and `?touch=0` say it by hand). It gives back an object:

| | |
|---|---|
| `show({ numbers, texts, now, width, height })` | Needed. After every picture: the game's numbers, its text and boxes read into objects, milliseconds |
| `held()` | Needed. The names of the actions that the page holds for the next step, `[]` for none |
| `look` | Needed. `{ x, y }`: how fast the mouse turns, 1 as usual, below 0 the other way round |
| `live({ sound, values, keys, settings, comfort, resume, locked })` | Needed. Once, before the first step: the sounds (`sound.loud(0 to 1)` for all, `sound.loud(0.5, 'music')` for one channel; also in a game without any), `values` (see "Values"), `keys` (see below), `settings.open()` lays the usual settings over the page and `settings.opened` says whether they are there, `comfort` what the player chose there for the page's own words: `letters` (1, 1.25 or 1.5 times as large), `ground` (a dark one behind them) and `calm` (less motion), `loud(KIND)` (0 to 1, of `all`, `effects`, `music`, `speech` or `ambient`), `resume()` holds the mouse again, `locked()` says whether it is held |
| `paused`, `still`, `dark` | While true: the game stands still; the sounds do; nothing is drawn, because the page covers it all |
| `wants()` | While `paused`: true asks for one step, when the page has set something |
| `alone` | While true: keys and mouse do nothing in the game, only what the page holds counts. For a title whose menu the page draws |
| `touch`, `turned()` | Without `touch` the page gets the controls above, and they go away while it is `paused` or `alone`. `touch: true` when it has controls of its own for fingers: none of ours are made then. `touch: false` when there shall be none, and a phone is told that the game needs a keyboard. `turned()` gives `[across, up]`, how far they turned since the last step, in radians |
| `pad` | `false` when gamepads shall do nothing here, as for a page that reads them itself |
| `comes(part)` | How much of the wait for files, for what the graphics card makes of them and for the first picture is over, 0 to 1: a guess from what this visit has measured, never going back. 1 only when the game begins |

**`keys`, for a screen of its own.** With a page of the game's own F1 and `PadBack` open nothing by themselves. `list()` gives every action as `{ name, keys, first, called }`: its keys now, those of the game, and what to call them for the player. `await next()` gives the key or button that is pressed next, which does nothing else, or null for Escape. `change(name, code)` puts a key in place of the action's keys, or a button in place of its buttons; `set(name, codes)` gives it exactly these. Both give back why it can't be, or nothing. `shared(name, code)` names other actions that have it, `reset()` gives all back, `label(name)` is what to press now, and `pad` is true while a gamepad was used last. `held()` works by names, so nothing of it changes there.

Styles, letters and pictures for it lie beside it in `assets/page/`. `texts` come from the player's game, so set them with `textContent`. `orc see` and `orc play` use the page too. `orc publish --one-file` takes it along: what the page finds by `import` of a script beside it, by `new URL('style.css', import.meta.url)`, by `fetch` and by `url(..)` in a style is then in the file, also when it lies elsewhere in `assets/`. An address that is put together in another way isn't found there, and a script for a worker or for sound has to do without imports.

On a phone the page begins on the low level, and a file that also lies in `assets/light/` under the same name comes from there: a lighter model, picture, sound or font.

## Values

A page can set numbers, choices and colours in a running game: a slider for the width of a door, a fabric, a time of day. The game names them, and nothing else gets in. A game that names none is as it always was.

```blood
const DOOR: u32 = 0
const WOOD: u32 = 1

fn about() -> kit.About {
    kit.about("The Door").number("door_width", 0.6, 1.8, 0.78).choice("wood", ["oak", "walnut"], 0)
        .listens_to("https://www.example.com")
}
fn set_from(mut g: Self, v: kit.Values) { g.door = v.number(DOOR) ; g.wood = v.choice(WOOD) }
```

There are `.number`, `.whole`, `.choice`, `.flag` and `.color`, 64 values at most. In `orc_about` they stand so, and only when there are any:

```json
{"values": [{"name": "door_width", "kind": "number", "low": "3F19999A", "high": "3FE66666", "first": "3F47AE14"},
            {"name": "wood", "kind": "choice", "of": ["oak", "walnut"], "first": "00000000"}],
 "pages": ["https://www.example.com"]}
```

`low`, `high` and `first` are the bits of a 32-bit number, so that both sides have exactly the same one. A choice travels as the number of its word from 0, a flag as 0 or 1, a colour as 0xRRGGBB.

**When they count:** before the next step, and before the next picture while the game stands still. In between they wait, and of many for one value only the last is taken. A written play sets them with `set door_width 0.78`, a colour without its #, so a game with values can be tested like any other.

**From the game's own page** (`assets/page/page.js`): `live({ values })` brings `values.set({ door_width: 0.9 })`, which gives back what it left out as `[{ name, why }]`, and `values.list()`, every value with what it may be and what it is `now`.

**From a page that shows the game in a frame**, by `postMessage`:

| To the game | Its answer |
|---|---|
| `{ orc: 1, id, set: { door_width: 0.9, wood: 'walnut' } }` | `{ orc: 1, id, refused: [] }`, or `[{ name, why }]` for each that it left out; the rest counts |
| `{ orc: 1, id, ask: 'values' }` | `{ orc: 1, id, values: [{ name, kind, low, high, of, first, now }] }` |
| `{ orc: 1, id, ask: 'numbers' }` | `{ orc: 1, id, numbers: { state: 'playing', .. } }`, `null` while it has none |
| `{ orc: 1, id, ask: 'state' }` | `{ orc: 1, id, state: { is, part, rests, why, since } }`. `since` is another number after the game's page has loaded anew: then it has none of the values that you set. `is` is `loading` (with `part`, 0 to 1), `playing` or `failed` (with `why`, a sentence for a person). `asks: true` while it is loading: it says something and waits for a key or a tap, so the frame has to be seen. `asks: true` when it has failed: it has a button that goes on |
| `{ orc: 1, id, rest: true }` | The same. The game stands still, draws nothing and is silent until `rest: false`. A game for two goes on |

`id` is a number or a short text of yours. `state` and `rest` are answered from the first moment on, also by a game without values. The others are answered only once the game's files are there, so ask until it does. [`docs/examples/made-to-measure.html`](https://github.com/dnh33/bloodwick/blob/main/docs/examples/made-to-measure.html) has a function to copy that does all this, and [`made-to-measure.blood`](https://github.com/dnh33/bloodwick/blob/main/docs/examples/made-to-measure.blood) is its game.

**The short way:** `embed.js`, which `orc publish` puts beside the game, does all of this and is one line in any page:

```html
<script type="module" src="game/embed.js"></script>
<orc-scene src="game/"><img src="cover.jpg" alt="A door in a white wall"></orc-scene>
```

What stands between the tags is seen until the game draws, and where it can't; a game that stopped with a button to go on is seen itself. It loads when the visitor comes near, one after the other where a page has several, and rests while nobody sees it. `await scene.set({ door_width: 0.9 })` gives what was left out, also when it is called before the game is there; `scene.values()`, `scene.numbers()`, `scene.pause()` and `scene.play()` do as they say; `progress`, `ready` and `failed` are its events. With `quiet` the mouse, fingers and keys stay with the page. It is 16 to 9 unless your styles say otherwise. The head of `embed.js` has the whole list, and [`docs/examples/on-a-page.html`](https://github.com/dnh33/bloodwick/blob/main/docs/examples/on-a-page.html) is a page with two. A game on another site has to name the page's site, as below. Each scene is a game of its own with its own memory on the graphics card: a few on a page are fine, not dozens.

**Who may, and what gets in:**

- Only the page directly around the frame is heard, and only from the game's own site or one that `.listens_to` names, letter for letter: https, no path, no `*`. (http works for `localhost` and `127.0.0.1` only.) The browser itself says who sent a message. A file or a sandbox without a site is never heard. The answer goes to that site alone.
- A name that the game doesn't have, another type, a number out of its range, infinite or none: left out, and the value stays as it was. The page's code looks, and the game looks once more by itself.
- A value is one number to the game, never code, an address or a path. Words of a choice are compared with the game's own list, and only their number goes on.
- 64 messages in a tenth of a second are read, the rest is passed over.
- In a game for two nobody sets anything: the other machine wouldn't know of it, and one player's page has no business in the other's game.

This says who may set values, not who may show the game. For that your web server sends a header with the game's page, `Content-Security-Policy: frame-ancestors 'self' https://www.example.com`; it can't stand in the page itself. And whatever a visitor's own page sets, the visitor can set too: prices and orders are worked out and checked on your server, never taken from the game.

## A game's folder

```
workspace.blood    the compiler's version and the members
game/              the package `game`: package.blood, game.blood, web.blood (the exports)
engine/            copies of the engine's packages; `orc new` puts them there, nobody edits them
assets/            files the game asks for
plays/             written plays, one FILE.play each
AGENTS.md
```

A starter in this repository is the same without `engine/`.
