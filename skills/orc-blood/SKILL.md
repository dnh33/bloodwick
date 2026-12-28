---
name: orc-blood
description: Build, change, check and publish small 3D browser games with ORC BLOOD, a game engine in the language Blood that is worked from files with one command, orc. Use when somebody wants a new 3D game for the browser made with ORC BLOOD, or when a folder has workspace.blood, game/game.blood and engine/kit in it. Not for other engines, 2D pages or games for several players.
license: MIT OR Apache-2.0
---

# ORC BLOOD

You write the game, look at pictures of it, play it and check it, all from files and with the command `orc`. A person plays it in their browser and says what should be different.

**Inside a game, its own `AGENTS.md` comes first.** It was written for the engine that lies in that game. This page only brings you there.

## What it needs
- Linux on x86-64, a Mac with Apple silicon, or Windows on x86-64.
- Node 22 or newer, and Git.
- To play: a browser with WebGPU, such as a current Chrome or Edge.

## Begin a game
```sh
git clone https://github.com/TheOrcDev/orc-blood
node orc-blood/cli/orc.mjs doctor --install            # once: fetches 470 MB (Windows: 940 MB) into one folder, tries everything
node orc-blood/cli/orc.mjs new my-game --from space    # or: --from arena
cd my-game
```
- The repo is public and needs no login. If the clone fails, it is the network or Git on this computer: say what Git said. There is no other source, also not on npm.
- `npm install -g ./orc-blood/cli` makes the command `orc`, as it is called from here on. Without it write `node PATH/orc-blood/cli/orc.mjs`.
- `space` is a ship that flies through gates. `arena` is a figure that runs over a court and jumps. Take the one that is nearer to the idea, and make it your own; there is no empty one. Both bring the same engine, also for figures with a skeleton.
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
| `check` | Types, files, shaders, sounds, unit tests and all kept plays. `--quick` only looks at types and rules, in seconds |
| `see` | Pictures, a strip of pictures or a film, without a window |
| `play` | Plays written input from `plays/`, the same every time, and says whether what you expect came true |
| `sound` | Makes the game's sounds and measures them |
| `model` | Measures a `.glb` and shows it from eight sides |
| `open` | For a person: the game in their own browser |
| `upgrade` | Brings a newer engine into the game. Shows first what would change |
| `publish` | The finished game as a plain folder for a web host. It puts nothing online |
| `blood` | The guide to the language |

Each takes `--json`, and `orc help COMMAND` says more. Exit code 0 is pass, 1 is fail, 2 means that nothing was judged. Never call the compiler `blood` directly.

## How to work
1. Say in one sentence what the player does, how one wins and how one loses. Build that first, small, with plain shapes.
2. Change a little, then `orc check --quick`.
3. **Look.** `orc see` draws the game; open the picture and judge it as a player would. What is unclear, empty, too dark or ugly? A green check says nothing about looks.
4. **Play.** Write `plays/win.play` and `plays/lose.play` with what you expect, and run them with `orc play`. `orc check` runs all kept plays again.
5. Go on until the idea is there: goal, danger, win, loss, starting again, sounds. Then the whole `orc check`.

Two rules that are easily broken: no clock and no chance without the seed, for the same input must give the same game; and drawing never changes the game.

## A newer engine for a game that is there
Only when somebody wants it, and with the game's state in Git. `git -C orc-blood pull` brings the engine, `orc upgrade` in the game's folder shows what would change and what the game has to change, `orc upgrade --yes` does it, checks, and goes back by itself when that fails.

## Before you say that it is done
- `orc check` passes. Read what it says it did **not** check, and pass that on.
- You have looked at pictures of the beginning, the middle, the win and the loss.
- `CREDITS.md` says whose each model, picture, sound and font is.
- Tests draw in software. They say nothing about speed, and you can't hear whether a sound is beautiful. Say so instead of promising it.
- Your answer ends with how to play, as its last line: `orc open` and the game folder's full path, with `orc` called the way you call it yourself.

## What it can't do
No gamepad, no touch, no saved games, no open landscape, nothing that falls and stacks, one player only. If the idea needs one of these, say so at once and offer what is near it.
