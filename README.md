<p align="center">
  <img src="docs/readme/header.webp" width="838" alt="ORC BLOOD: the head of an orc beside the name, on black, with blood dripping from the lower edge">
</p>

<h3 align="center">You say one sentence.<br>Your coding agent builds a small 3D game for the browser.</h3>

<p align="center">
  <a href="https://blood-lang.org/"><img alt="Made with Blood" src="https://shieldcn.dev/badge/made_with-Blood-a80f16.svg?size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:Droplet&amp;logoColor=ff6b63"></a>
  <a href="https://caniuse.com/webgpu"><img alt="Runs in the browser, with WebGPU" src="https://shieldcn.dev/badge/runs_in-the_browser-a80f16.svg?size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:Gamepad2&amp;logoColor=ff6b63"></a>
  <a href="#from-nothing-to-a-game"><img alt="Works on Linux, Mac and Windows" src="https://shieldcn.dev/badge/works_on-Linux%2C_Mac_and_Windows-a80f16.svg?size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:Monitor&amp;logoColor=ff6b63"></a>
  <a href="#what-doesnt-yet"><img alt="State: early" src="https://shieldcn.dev/badge/state-early-a80f16.svg?size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:Sprout&amp;logoColor=ff6b63"></a>
  <a href="#licence"><img alt="Licence: MIT or Apache 2.0" src="https://shieldcn.dev/badge/licence-MIT_or_Apache_2.0-a80f16.svg?size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:Scale&amp;logoColor=ff6b63"></a>
  <a href="https://github.com/TheOrcDev/orc-blood"><img alt="Stars on GitHub" src="https://shieldcn.dev/github/stars/TheOrcDev/orc-blood.svg?color=a80f16&amp;size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:Star&amp;logoColor=ff6b63"></a>
  <a href="https://github.com/TheOrcDev/orc-blood/commits/main"><img alt="Last commit" src="https://shieldcn.dev/github/last-commit/TheOrcDev/orc-blood.svg?color=a80f16&amp;size=xs&amp;mode=dark&amp;split=true&amp;labelColor=26262b&amp;labelTextColor=f2ede4&amp;valueColor=ffffff&amp;labelOpacity=1&amp;logo=lu:History&amp;logoColor=ff6b63"></a>
</p>

<p align="center"><b>Early version.</b> ORC BLOOD is experimental and not stable yet, and its graphics are still growing.</p>

ORC BLOOD is a game engine for coding agents, written in [Blood](https://blood-lang.org/). Your agent writes the game, looks at pictures of it, plays it and checks it. There is no editor: everything goes through files and one command, `orc`. You play in your browser and say what should be different.

<p align="center">
  <a href="docs/readme/our-game.webp"><img src="docs/readme/our-game.webp" width="804" alt="An orc in furs, seen from behind, walks over a snowy shore towards the sea, where low sun lies on the water and a rock arch stands in the haze"></a><br>
  <a href="https://long-thaw-blood.vercel.app">The Long Thaw, early demo</a>: the game this engine comes out of, not made with it or from one sentence
</p>

<p align="center">
  <a href="docs/readme/slipstream.webp"><img src="docs/readme/slipstream.webp" width="400" alt="Slipstream: a red spaceship flies through a glowing gate between rocks, with a ringed planet behind them"></a>
  <a href="docs/readme/sun-court.webp"><img src="docs/readme/sun-court.webp" width="400" alt="Sun Court: a fox in a blue coat runs over a tiled court by the sea, between two red beams"></a>
</p>

Two small games come with the engine, for you to play and to build on: **Slipstream**, a ship that flies through 24 gates between rocks, and **Sun Court**, a fox that lights four pads and jumps the beams. `orc see` took their pictures.

## One line to give your agent
In an empty folder, start your coding agent and say:

> Clone https://github.com/TheOrcDev/orc-blood, read skills/orc-blood/SKILL.md in it, and make me a small 3D game: YOUR IDEA

The skill tells it to set up what is missing, to begin from a starter, and to say at the end how to play.

No idea yet, or do you want to say more about how it should look? [orcblood.dev](https://www.orcblood.dev) has a longer prompt that you can change line by line, and a hundred examples.

If you make games more often, give your agent the skill for good, from the folder in which you cloned the repo:

```sh
mkdir -p ~/.claude/skills ~/.agents/skills
cp -r orc-blood/skills/orc-blood ~/.claude/skills/   # Claude Code
cp -r orc-blood/skills/orc-blood ~/.agents/skills/   # Codex, Cursor, Gemini CLI
```

## From nothing to a game
You need Linux on x86-64, a Mac with Apple silicon, or Windows 10 or 11 on x86-64. You also need Node 22 or newer, and Git.

```sh
git clone https://github.com/TheOrcDev/orc-blood
cd orc-blood
npm install -g ./cli             # makes the command `orc`; keep this folder
orc doctor --install             # fetches 470 MB into one folder of yours, 1 GB unpacked (Windows: 940 MB, 1.2 GB)
cd ..
orc new my-game --from space     # or: --from arena
orc open my-game                 # play it in your browser, Ctrl+C ends it
```

ORC BLOOD comes from this repo only, not from npm: `npm install -g ./cli` just puts the command on your own computer. If npm may not write there (EACCES), leave that line out and write `node orc-blood/cli/orc.mjs` wherever it says `orc`, or `node cli/orc.mjs` inside the repo. If PowerShell says that running scripts is disabled, write `orc.cmd` instead of `orc`.

`orc doctor --install` also tries everything once. If something is missing, it says what, and the command that brings it. To play you need a browser with WebGPU, such as a current Chrome or Edge. Slipstream also ran well in Safari 26.5 on a Mac, with picture and sound; Firefox is untried. Without WebGPU the page says what to do.

Then start your agent in `my-game` and tell it what the game should become. It finds its rules in `AGENTS.md` there.

A game keeps the engine it was made with. For a newer one, run `git pull` in `orc-blood`, then `orc upgrade` in the game's folder. [CHANGELOG.md](CHANGELOG.md) says what changed.

## What works
| `orc` | What it does |
|---|---|
| `new` | Begins a game from a starter: `space` is Slipstream, `arena` is Sun Court |
| `check` | Types, files, shaders, sounds, unit tests, and every play that passed once. Says what to do about each mistake, and what it did not check |
| `see` | A picture, a strip of pictures or a film, without a window or a graphics card |
| `play` | Plays written input, the same every time, and says whether what you expect came true |
| `sound` | Makes a game's sounds and measures them: silent, clipped, a tick, a beep. With a sound's name also a picture of it, and a `.wav` for a person to listen to |
| `open` | The game in your own browser, built again when a file changes |
| `model` | Measures a `.glb` model or figure, finds its faults, and shows it from eight sides, and a figure's clips moment by moment |
| `upgrade` | Brings a newer engine into a game: shows first what would change, then checks and goes back if it fails |
| `publish` | The finished game as a plain folder with its licences. Asks whose each model, picture, sound and font is. You put it online yourself |
| `doctor` | What is missing on this computer, and brings it. How much disk the builds take, and clears it |
| `blood` | The guide to the language, for your agent |

Games have models, figures that move by the clips in their file, light and shadows, sounds, text and bars on the screen, walking and jumping, a camera that follows, and simple solids to bump into. The kit makes fourteen sounds by numbers, and a game can bring files of its own, `.wav` or `.mp3`, also for music. Both starters have sounds and music, and M mutes them. `orc help` says more about each command.

## What doesn't, yet
- **How far an agent gets alone, from one sentence to a good game, isn't shown yet.**
- **Speed is hardly measured.** Our tests draw in software and say nothing about it. The only real graphics chip we have tried is in an Apple M4. It drew both games and our figures, and 203 light figures at once at 60 pictures a second. Dense models, weaker chips and Safari are not measured.
- **We have tried it on one Mac only**, that one, with macOS 26, **and on one Windows computer only**, with Windows 11: there `orc doctor`, the tests and both games run in software, and Slipstream has been played in Brave on a real graphics card, where it ran smoothly. Its speed is not measured.
- **A program can measure sounds, but whether they are beautiful takes ears.**
- There is no gamepad, no touch, no saved games, no open landscape, and nothing that falls and stacks.
- Everything may still change, and Blood itself is young.

## Where to read on
- [docs/first-page.md](docs/first-page.md): what can't be guessed, such as which way is up and ahead
- [docs/blood.md](docs/blood.md): the language, for those who know Rust or TypeScript
- [kit/README.md](kit/README.md): what games are made of, with a whole small game as an example
- [docs/AGENTS.template.md](docs/AGENTS.template.md): the rules that every new game brings along for its agent
- [cli/README.md](cli/README.md): the command itself
- [AGENTS.md](AGENTS.md): for those who want to change the engine

## Licence
Our code is under [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), as you like. You can sell your game and keep it closed. Parts taken from others keep their own licence: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). One picture on this page is under neither licence: the orc in the snow, at the top, belongs to OrcDev. Who made the logo and the pictures here: [docs/readme/CREDITS.md](docs/readme/CREDITS.md).

What you contribute is under both licences too, unless you say otherwise.
