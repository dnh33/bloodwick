# orc

The one command of ORC BLOOD. It is written in Node, without packages. It brings what it works with itself: Blood, clang and the linker, and Playwright with Chrome's build without a window, which draws in software.

```sh
node cli/orc.mjs doctor --install    # once: 480 MB to fetch, about 1 GB on the disk after the first game (Windows: 950 MB and 1.2 GB)
npm install -g ./cli                # once, if you like: then it is just `orc`; keep this folder
orc help
```

Every command answers in short text, or in JSON with `--json`. The exit code is 0 for pass, 1 for fail, and 2 when nothing was judged. Each problem says what is wrong, where, and what to do.

| Where | What |
|---|---|
| `lib/visit.mjs` | Opens a published folder like somebody who has never been there |
| `lib/version.mjs`, `lib/upgrade.mjs` | Which engine this is, and how a game gets to it |
| `lib/cache.mjs` | Keeps what Blood keeps below a limit, also while others build |
| `lib/open.mjs` | Serves a game for a person's own browser, and builds again when a file changes |
| `maker/`, `lib/maker.mjs` | What `orc make` runs in a browser without a window: Python with a modelling kit, and the baking. What it stands on is fetched at the first `orc make`, 20 MB |
| `viewer/` | The small games that show a model or a figure for `orc model` and a surface for `orc make`; `stand/` stands in front of a game's own code and borrows its light for `orc judge` |
| `lib/finish.mjs`, `lib/pixels.mjs` | What makes a model a lazy one, and what its pictures show |
| `lib/judge.mjs`, `lib/stand.mjs`, `lib/verdict.mjs` | The sheet beside a photo, who judges it, and what is kept of that |
| `CONTRACT.md` | What a game exports so that this command and the page can run it |
| `orc.mjs`, `lib/` | The commands |
| `web/` | The page of every game, and what plays its drawing commands. `game.js` and `play.js` run in Node too |
| `tests/` | `npm test --prefix cli`; `tests/fresh.sh` tries everything on a bare Linux |

Everything it brings, and everything it keeps, lies in one folder: `~/.local/share/orc-blood`, on Windows `%LOCALAPPDATA%\orc-blood`, or what `ORC_HOME` names. Each part is one file from its maker, pinned by SHA-256 in `lib/tools.mjs`. To be rid of it, delete that folder.

What Blood keeps of its builds there, 80 to 330 MB for each folder it works in, stays below 5 GB: after a build, `orc` removes first what belongs to deleted folders and then what was not used for longest. `ORC_CACHE_GB` sets another limit in GB, or `off`; one line in `~/.config/orc-blood/cache-gb` does the same for all your shells. Only what `orc` had made ever goes: Blood used without it keeps its cache elsewhere, and is left alone also if it works in this one. `orc doctor` says how much it is and what could go; `orc doctor --clean` removes that at once. Whatever goes comes back with the next build of its game, which is slower that once.

Linux on x86-64, Macs with Apple silicon, and Windows on x86-64.

On Windows a game's own unit tests need two things that `orc` doesn't bring: clang 16 or newer (`winget install LLVM.LLVM`) and "Desktop development with C++" from Visual Studio's installer. All else works without them. `lib/move.mjs` says what is different there with files that several programs use, and `tests/windows.mjs` what a test has to do differently.

## A slow computer

Settings, as environment variables. Without a graphics card one picture can take minutes.

| Variable | What | Without it |
|---|---|---|
| `ORC_PATIENCE` | Seconds that the page may take to answer; a picture gets a third of it for each of its `ORC_WARM` drawings | 90 |
| `ORC_STEP_PATIENCE` | Seconds that one step of a play may take. Loading a game's files has 60, or this when it is more | 15 |
| `ORC_WARM` | How many times a moment is drawn before its picture is taken, so that light, mirrors and edges have come together. Fewer is quicker and grainier | 12, and 4 for the sheets of `orc model` |
| `ORC_MOVING` | With it the game plays on between those drawings, as it does for a player: this shows what smears | off |
| `ORC_BANK` | A folder of good models. `orc judge` sets the one beside a model whose name fits best | none |
| `ORC_SIDE` | How many plays `orc check` runs side by side | 4 |
