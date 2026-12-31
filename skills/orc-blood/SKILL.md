---
name: orc-blood
description: Build, change, check and publish small 3D browser games, above all horror, with Bloodwick, a fork of the game engine ORC BLOOD. It is written in the language Blood and worked from files with one command, orc. Use when somebody wants a new 3D game for the browser made with Bloodwick or ORC BLOOD, or when a folder has workspace.blood, game/game.blood and engine/kit in it. Not for other engines, 2D pages or games for several players.
license: MIT OR Apache-2.0
---

# ORC BLOOD, the fork Bloodwick

You write the game, look at pictures of it, play it and check it, all from files and with the command `orc`. A person plays it in their browser and says what should be different.

**Inside a game, its own `AGENTS.md` comes first.** It was written for the engine that lies in that game. This page only brings you there.

## What it needs
- Linux on x86-64, a Mac with Apple silicon, or Windows on x86-64.
- Node 22 or newer, and Git.
- To play: a browser with WebGPU, such as a current Chrome or Edge.

## Begin a game
```sh
git clone https://github.com/dnh33/bloodwick
node bloodwick/cli/orc.mjs doctor --install            # once: fetches 480 MB into one folder (1 GB on the disk; Windows: 950 MB, 1.2 GB), tries everything
node bloodwick/cli/orc.mjs new my-game --from space    # or: --from arena, --from walk
cd my-game
```
- The repo is public and needs no login. If the clone fails, it is the network or Git on this computer: say what Git said. There is no other source, also not on npm.
- `npm install -g ./bloodwick/cli` makes the command `orc`, as it is called from here on. Without it write `node PATH/bloodwick/cli/orc.mjs`.
- `space` is a ship that flies through gates. `arena` is a figure that runs over a court and jumps. `walk` is seen out of one's own eyes: **take it for every first-person game**, its controls are right. Take the one that is nearer to the idea, and make it your own; there is no empty one. All bring the same engine, also for figures with a skeleton.
- Make the game in a folder of its own, never inside the engine's repo.

## Read before you write
1. `AGENTS.md`: the rules of this game.
2. `engine/kit/README.md`, and the whole small game in `engine/kit/example/game/`.
3. `engine/docs/first-page.md`: up is +y, ahead is -z, metres.
4. `orc help play`: how a play is written.
5. `engine/docs/blood.md`: the language. **Blood is neither Rust nor TypeScript**, and guessing costs more than reading. `orc blood guide list`, `orc blood map --sig 'kit.*'` and `orc blood show NAME` answer the rest.

You write in `game/`, `assets/` and `plays/`. Leave `engine/` and `game/web.blood` alone.

A starter is a whole game with its models and its plays. For another game, let go of what isn't yours: `AGENTS.md` says how, under "Make the starter your own".

## The commands
| `orc` | What it is for |
|---|---|
| `doctor` | What is missing on this computer; `--install` brings it |
| `new` | Begins a game from a starter |
| `check` | Types, files, shaders, sounds, unit tests and all kept plays. `--quick` only looks at types and rules, in seconds; `--tests` at those and the unit tests, for tuning numbers |
| `see` | Pictures, a strip of pictures or a film, without a window |
| `play` | Plays written input from `plays/`, the same every time, and says whether what you expect came true |
| `speed` | Measures pictures a second and the processor's share on this computer's real graphics card. Loads the card fully: ask the person first, and never run it on a stranger's game |
| `sound` | Makes the game's sounds and measures them |
| `make` | Makes a `.glb` model, a figure or a person with skeleton and poses out of a short script in `models/`, without Blender: `docs/models.md`, also when somebody only asks for a model |
| `bench` | For a person: they say or type what they want, and a model grows in their browser, written by their own Claude Code |
| `model` | Measures a `.glb` and shows it from eight sides |
| `judge` | Sets a model beside a photo of a real one and the best there is, in the game's own light, and lets a second Claude name what is weakest. A new game is published only when all its models have passed |
| `bend` | Turns every joint of a figure as far as it goes and says where its skin tears |
| `bones` | Lets a game's rules know where a figure's joints are |
| `open` | For a person: the game in their own browser |
| `upgrade` | Brings a newer engine into the game. Shows first what would change |
| `publish` | The finished game as a plain folder for a web host. It puts nothing online |
| `blood` | The guide to the language |

Each takes `--json`, and `orc help COMMAND` says more. Exit code 0 is pass, 1 is fail, 2 means that nothing was judged. Never call the compiler `blood` directly.

## How to work
1. Say in one sentence what the player does, how one wins and how one loses. Build that first, small, with plain shapes: they show whether it plays well, not how it is to look.
2. Change a little, then `orc check --quick`.
3. **Look.** `orc see` draws the game; open the picture and judge it as a player would. What is unclear, empty, too dark or ugly? A green check says nothing about looks.
4. **Play.** Write `plays/win.play` and `plays/lose.play` with what you expect, and run them with `orc play`. `orc check` runs all kept plays again.
5. Go on until the idea is there: goal, danger, win, loss, starting again, sounds.
6. **Then the looks,** by `engine/docs/looks.md`, and give them as much time as the rules: the three to five things one looks at most become sculpted models with baked surfaces (`orc make`, out of short scripts: `engine/docs/models.md`), each begun from a photo of a real one, passed by `orc model` and then by `orc judge`, then ground, light and signs. Mend until its list of what gives a beginner's work away finds nothing more.
7. Then the whole `orc check`.

Two rules that are easily broken: no clock and no chance without the seed, for the same input must give the same game; and drawing never changes the game.

## A newer engine for a game that is there
Only when somebody wants it, and with the game's state in Git. `git -C bloodwick pull` brings the engine, `orc upgrade` in the game's folder shows what would change and what the game has to change, `orc upgrade --yes` does it, checks, and goes back by itself when that fails.

## Before you say that it is done
- `orc check` passes. Read what it says it did **not** check, and pass that on, above all when the game's unit tests could not run because this computer has no clang.
- You have looked at large pictures of the title, the game, the win, the loss and one from close by, and none shows what `engine/docs/looks.md` calls a beginner's work. Say what still isn't good.
- `CREDITS.md` says whose each model, picture, sound and font is.
- Tests draw in software. They say nothing about speed, and you can't hear whether a sound is beautiful. Say so instead of promising it.
- Your answer ends with how to play, as its last line: `orc open` and the game folder's full path, with `orc` called the way you call it yourself. Say above it to open a terminal, paste the line and press Enter. For somebody who doesn't want one, `orc publish --one-file` makes `publish.html`, a page that opens by a double click in Chrome.

## On a phone
A game plays on a phone held sideways by itself, with a stick and buttons for two thumbs. Look at it with `orc see --phone`, and let the words fit: "On a phone" in `engine/kit/README.md`.

## What it can't do
No open landscape, nothing that falls and stacks, one player only. If the idea needs one of these, say so at once and offer what is near it.
