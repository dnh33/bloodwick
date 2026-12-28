# Changes

One number for the whole engine: packages, kit, `orc`, starters and guide. Below 1.0.0 the middle number goes up when something **breaks**, and the last one for everything else.

For agents who bring a game to a newer version: `orc upgrade` in the game's folder shows the parts of this file that the game has not seen. Under **Breaks** stands for each point what it was, what it is now, and what to change in `game/`. Do these one after the other, the oldest version first, and run `orc check` after each.

For those who change the engine: whoever changes something that a game notices writes it under "Unreleased", in the same commit. The parts are **Breaks**, **New** and **Mended**, one line for each thing.

## Unreleased

### New

- `orc check --tests` looks only at types, rules and the game's own unit tests, without a picture and without the plays: for tuning a game's numbers.

### Mended

- `orc check` shows mistakes of form first, and says when names that are missing elsewhere may only follow from them: one wrong bracket could stand in the middle of thirty other messages.
- `AGENTS.md` of a game says that files are read one at a time, because many agents' tools cut a long output off, and a file above 30 KB in parts.
- `docs/blood.md` and `kit/README.md` show how a small helper for an own shape is written: as a `fn` beside it, because a closure kept in a `let` cannot use the local values of the function around it.
- `AGENTS.md` of a game says how a failed unit test shows its values, and what to tell a person about a game that looks with the mouse: click the picture first, and Escape gives the mouse back.
- A game with many large pictures could end with a trap while it loaded, most of all on `high`: all of them waited in the game's memory for the first picture. Now the page hands them to the graphics card on the way.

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
