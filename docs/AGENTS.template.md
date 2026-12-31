# AGENTS.md

This is an **ORC BLOOD** game written in **Blood 0.0.26** (browser WebGPU, single-player 3D).

Start in `game/game.blood` with `impl kit.Game for Play`, read `engine/kit/README.md`, and leave `game/web.blood` untouched.

Read one file at a time. Many agents' tools show only the beginning of a long output, and several files in one `cat` are soon too long. Every guide in `engine/docs/` and `engine/kit/README.md` fits by itself; read a file above 30 KB, such as `engine/plain/shader.blood`, in parts (`wc -c` shows the size).

## Commands

Run everything through `orc` — never invoke `blood` directly in parallel (two Blood runs in one folder cancel each other, `blood` is not on `PATH`, and `orc` sets the wasm32 workarounds).

```sh
orc doctor [--install]                   # check or install Blood 0.0.26, clang, wasm-ld, browser
orc check [--quick | --tests] [--json]   # full check, --quick (types and rules, in seconds) or --tests (those and the unit tests, for tuning)
orc see [play] [--strip 12] [--at 7.6s]  # shot, strip, or --film, from that time on -> .orc/see/; --no-words, --json
orc see --from 0,20,30 --to 0,0,0        # free camera shot (never changes game numbers)
orc see win --at 3s --at 16s --from eyes --from 26,16,22 --to 0,1,-6   # several moments and cameras: ONE run, one browser start; review a scene like this
orc see win --at 3s --phone              # as on a phone held sideways: the stick, the buttons and the words for two thumbs
orc see win --film --for 5s --level low  # a film; says how long it takes, and what is there stays playable when it is ended early
orc see win --film --sound               # with everything the game asks to be heard, mixed at the end
orc play win [--watch ship.x,sound.pass] # run plays/win.play, check expects, watch numbers and how often a sound began
orc play --auto [--write FILE] [--json]  # drive the game via auto(); optionally record a play
orc make NAME [--draft] [--json]         # a model: models/NAME.py -> assets/NAME.glb, then judges it as orc model does. engine/docs/models.md
                                        # or concrete, stone, metal that repeats without a seam, for walls and floors
orc bench [--no-browser]                 # for a person: say what you want and a model grows in the browser, by their own Claude Code. You use orc make
orc model FILE.glb [--json]              # is this model or figure fit, and not a lazy one: its surfaces, measures, clips, joints; a sheet from eight sides and one of its clips -> .orc/see/
orc judge NAME --ask [win --at 9s]       # that model beside a photo of a real one and the best one there is, in this game's light, and a second Claude names its three weakest things
orc bend FILE.glb [--json]               # turns every joint as far as it goes: where skin tears, a part comes off or is stretched -> .orc/see/bend-NAME.png
orc bones assets/fox.glb                 # a figure's joints for the rules: where a hand is, which limb a blow meets. engine/kit/README.md, "Where a joint is"
orc speed win --at 5s --at 40s           # real graphics card speed and processor share (ask the person first; never on a stranger's game)
orc sound [hit] [--json]                 # measure the game's sounds; with a name also .png and .wav in .orc/sound/
orc open [--no-browser]                  # for a person: play it in one's own browser, Ctrl+C ends it
orc publish [--one-file]                 # the finished game: publish/ for a web host, or all of it in one publish.html that opens by a double click
orc upgrade [--yes]                      # bring a newer engine into this game: shows first what changes and what you have to change; --yes does it, checks, and goes back if that fails
orc blood guide list                     # list Blood's built-in guide topics (std, language, traps, ...)
orc blood map --sig 'kit.*'              # list signatures in a package or module; until the tools are there, read engine/kit itself
orc blood show NAME                      # inspect a symbol's docs, signature, or callers
```

- Every `orc` command prints short text by default or `--json`. Exit codes: `0` pass, `1` fail, `2` not counted (bad flags, missing tool, or play with no `expect`).
- `orc check` always ends by listing what it did **not** check. Tell the person that too, above all when the game's unit tests could not run because this computer has no clang. Never report "done" without looking at a picture (`orc see`) and running a play (`orc play`).
- End your answer to a person with how to play, as its last line: `orc open` and this folder's full path, with `orc` called the way you call it yourself. Never put that path into a file of the game. Say above it what to do with that line, for not everybody has used a terminal: open one, paste the line, press Enter; the game opens in the browser, and Ctrl+C ends it. If the game looks with the mouse (`.mouse(.Look)`), add: click the picture first, that click takes the mouse, and Escape gives it back. The first click also begins the game when the action is called `begin` and has `Mouse0` among its keys; with any other name it only takes the mouse.
- Whoever doesn't want a terminal gets a page: `orc publish --one-file` makes `publish.html`, which opens by a double click in Chrome and can be sent to a friend. Offer it, or make it at once if they seem new to this.
- Keep passing plays in `plays/*.play`: `orc check` re-runs kept plays so earlier behavior cannot regress silently.
- In a unit test (`game/*_tests.blood`) compare two values: `assert reached >= 5` shows both when it fails, a plain condition such as `assert all_reached` shows none. Write one test for each case instead of a loop over them, or the answer doesn't say which one failed.

`orc help COMMAND` says more about each; `orc help play` is all there is to know about writing a play, also how one sets what a web page may set ("Values that a page sets" in `engine/kit/README.md`):

```
# plays/win.play
wait 1s
until state = won within 60s hold thrust
expect score >= 3
see won                                  # optional render checkpoint during orc check (also: see at 10s mid)
```

## Make the starter your own

The folder began as a whole game: code, models, plays that passed. If yours is another game:

1. Let go of its plays before you change the rules: `orc play --forget plays/*.play`, then delete those files. `plays/kept.json` is orc's own list of the plays that passed; never write into it. A play that is gone but still on that list makes `orc check` fail.
2. Keep `game/web.blood` and `game/package.blood`. Read the other files in `game/`, then write yours in their place, a few at a time, so that `orc check --quick` stays green.
3. Delete what your game doesn't load from `assets/`, and its line under "What it began from" in `CREDITS.md`. What you keep keeps its line.
4. Make your own `win.play` and `lose.play` as soon as the game can be won and lost. Nobody writes a win by hand in a game that is steered: write `auto()` in `game.blood`, a simple player that wins, and let `orc play --auto --write plays/win.play` record it. Put your `expect` lines at its end, and a `wait 3s` behind them if the end picture comes later.

## Looks

**Do the 3D properly from the first model on; nobody should have to ask for it.** Plain shapes are for finding out whether the game plays well, and no person is shown them as the game. `orc model` and `orc make` fail a lazy model: no surface pictures, one flat colour, a surface as smooth as plastic, edges like knives, never sculpted, or only a draft.

- `orc model FILE.glb` has to say PASS for every model that the game loads. Run it on each one you make or bring, and look at the sheet it draws.
- Before you make a model, bring a photo of a real one: `models/NAME.photo.jpg`. When it passes `orc model`, run `orc judge NAME --ask`, mend the three weakest things that a second Claude names, and judge it again until nothing is open. `orc publish` stops when a model of yours has no such verdict. `engine/docs/models.md`, "Beside the real thing", says how.
- When it fails, make the model better: `sculpt` every solid part, give each material wear, dirt and `fine` relief. Never answer with noise in a picture, and never with a reason that only lets it through.
- Is a thing truly smooth and plain, such as new enamel or a ball of light plastic? Then write down why, in the model itself: `PLAIN = 'why'` in `models/NAME.py`, or `orc model FILE.glb --plain "why"`. Everybody who judges the model gets to read it.
- The starter's models have surfaces and pass for laziness. They are still only a start: what your game shows close up, make for your game. A few of them (the arena's courier, its palm leaves and lights, the foot of its court) are open where nobody looks or lit softly on purpose, and `orc model` says so.

Before anybody else sees the game, read `engine/docs/looks.md` and work by it:

1. The three to five things one looks at most become models with baked surfaces. `orc make NAME` makes them out of a short script of parts, with wear, dirt and relief: `engine/docs/models.md` has a whole lantern and a figure with joints to begin from.
   An opponent of stone or metal, such as a golem, a statue or a robot, you can make yourself, with joints and movements: the same guide says how. People, and creatures that walk on two legs, begin with `human()` there, with skeleton, poses, clothes and hair. Animals on four legs you can't: take a file with a skeleton.
2. Then the ground and where things meet it, light and air, signs and words.
3. Look at large pictures (`orc see win --at 2s --at 9s --size 1440x810`), name the three things that look most like a beginner's work, mend them, and look again until there are none.
4. The same on a phone: `orc see --phone` for the title, the game and the end. Every game is played there too, by a stick and buttons that the page makes out of your actions. The words have to say what a thumb does ("Tap to begin", by `p.words.hands`), nothing important may lie under a thumb, and small text has to be read at arm's length. "On a phone" in `engine/kit/README.md` has the few lines for it.

## Folder layout

- `workspace.blood` — pinned Blood version and workspace members.
- `game/` — your game code (`package.blood`, `game.blood`, and `web.blood` — leave `web.blood` as generated). All `.blood` files in it begin with `namespace game` and see each other without any import.
- `engine/` — vendored engine packages (`engine/kit/README.md`) and `engine/docs/` copied by `orc new`, and `engine/art/`, which makes models. **Do not edit `engine/`.**
- `models/` — if you make models: one `NAME.py` for each, out of which `orc make NAME` writes `assets/NAME.glb`. (`art/` is for those made with `engine/art/sculpt.mjs`.)
- `assets/` — files loaded by the game.
- `plays/` — deterministic `.play` scripts, and `kept.json`, orc's list of those that passed.
- `CREDITS.md` — who made the game, and whose each file in `assets/` is; `orc publish` asks for it.
- `CLAUDE.md`, `GEMINI.md` — only lead to this file.

## Non-obvious rules

1. **Blood is not Rust or TypeScript.** Read `engine/docs/blood.md` and use `orc blood guide|map|show` before guessing:
   - No `use`/`import`, no `::` (use `.`), no `let mut` (`let` is mutable), no `as` casts (use `.to_f32()`, `.to_u64()`), no `usize`, no `/* */`, no `if let` (use `is` or `let ... else`), no `dyn`.
   - Every `const` needs `: Type`. Repeat `mut` at call sites (dot receiver `mut` is automatic); `move` is optional at call sites and values passed to `push`/`insert` are moved anyway.
   - Methods are `Type.name(x: Type, ...)`; traits use `impl Trait for Type`; `self` is reserved.
   - Enum values need `.Variant` or `Enum.Variant`. Derive `Eq` for `==`, derive `Copy` to copy, never derive `Clone`.
   - Return type goes before `needs` and `fails`. No `std.sys.Stdio` in game code — report values in `numbers` and inspect with `orc play --watch`.
2. **Never read a clock.** `step` runs at fixed `1/60` s (`kit.STEP`). Seed all randomness with `kit.dice(seed, "name")`. `draw` starts with an empty `kit.Picture` and must not mutate game state.
3. **Wire state, numbers, and restart cleanly.** Return `.Menu`, `.Playing`, `.Won`, or `.Lost` from `fn state`. Emit finite numbers in the same order every step via `n.number`/`n.count`/`n.place`/`n.flag`/`n.word`. Make restart an action in `about()` so plays can test win, loss, and restart.
4. **Never position HUD in pixels.** Use `p.words.text(.TopLeft, ...)` / `.box` / `.bar` (hundredths of `min(width, height)`).
5. **Diagnose black frames first.** Run `orc see --json` for shader/GPU errors, missing files, camera pose, and draw count.
6. **Check conventions before placing meshes or lights.** Read `engine/docs/first-page.md` (+Y up, -Z ahead, metres, CCW, camera-relative, reverse-Z, linear light, `kit.camera` lens in degrees).
7. **Never write first-person controls yourself.** Seen out of the hero's eyes, a game takes `kit.Player` (`engine/kit/README.md`, "Through somebody's own eyes"): mouse, walking, jumping, crouching and camera in one piece. From behind take `kit.Follow`. No minus before `look_y`; upside down is the player's choice in the page's settings. `orc check` measures it in the running game.
8. **Software rendering is for looks only.** Never take a time from `orc see`. Without a graphics card nearly all its time goes into drawing each picture 12 times, not into the way there: for a quick look put `ORC_WARM=4` in front and take a small `--size`. `orc speed` loads this computer's real graphics card fully: ask the person before running it, and never run it on a stranger's game. On a Mac, it leaves out what was measured beside other programs' work.
