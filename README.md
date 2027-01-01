<p align="center">
  <img src="docs/readme/bloodwick.webp" width="838" alt="Bloodwick, a fork of Orc Blood: the name in red and bone, its letter i a burning candle, and a pale face under a hood of red wax that looks into the flame">
</p>

<h3 align="center">In the making: a new kind of horror engine<br>for game developers in the age of AI agents.<br>A fork of ORC BLOOD.</h3>

<p align="center">
  <a href="#the-latest">The latest</a> ·
  <a href="#from-nothing-to-a-game">Start</a> ·
  <a href="#what-this-fork-adds">What this fork adds</a> ·
  <a href="#where-it-is-going">Where it is going</a> ·
  <a href="#what-comes-from-the-original">What comes from the original</a> ·
  <a href="#what-doesnt-yet">Limits</a> ·
  <a href="#licence">Licence</a>
</p>

You say what should happen in the dark. Your coding agent writes the game, looks at pictures of it, plays it and checks it, all from files and with one command, `orc`.

The horror we are after happens in the player's head: walls that breathe while you stare at them, a figure you only ever see from the corner of your eye. The look follows the story, closer to a painting than to a photograph.

**None of those mind effects is in here yet.** What works today is the world they will happen in: rooms by candlelight, faces that move, doors that somebody pushes against, water and ice, creatures that find their way to you, and a picture developed as film. [The latest](#the-latest) shows the newest parts, [What this fork adds](#what-this-fork-adds) lists all of them, and [Where it is going](#where-it-is-going) says what is still missing. Other small 3D games work too.

Bloodwick is dnh33's fork of [ORC BLOOD](https://github.com/TheOrcDev/orc-blood) by [OrcDev](https://github.com/TheOrcDev), and not the official engine. It is written in [Blood](https://blood-lang.org/), as the original is. The original is experimental, and so is this. The command and the folders keep their names, so most of what guides for ORC BLOOD say holds here too.

## The latest
As of 1 January 2027, all of it in `main`:

<p align="center">
  <a href="docs/readme/steel-door.webp"><img src="docs/readme/steel-door.webp" width="400" alt="A heavy steel door in a concrete bunker, its two riveted leaves half open. Green paint flakes to rust, a red lamp burns above, and a bare grey passage lies behind"></a>
  <a href="docs/readme/stream.webp"><img src="docs/readme/stream.webp" width="400" alt="A cave in blue ice. A small fall comes over its edge and runs as a foaming stream between dark round stones"></a>
</p>
<p align="center">
  Two examples, as the engine draws them: <a href="docs/examples/steel-door.blood">a steel door</a> and <a href="docs/examples/stream.blood">a stream under a glacier</a>.<br>
  The stones and the water are not there yet: the stones are too smooth and shine like plastic, and the foam looks painted from close by.
</p>

- **[Doors](kit/README.md#doors-and-drawers) that a hand moves:** opened by a finger's breadth to look through, slammed, held shut against whoever pushes, locked, kicked in. **[A heavy one of steel](kit/README.md#a-heavy-door)** has a bar, bolts and a key, and shivers under a blow from outside.
- **Sound through doors:** a voice or a bang comes from the doorway, duller with each shut door, and clears as one opens.
- **Running water and blue ice:** a stream that parts round stones, falls and foams, and ice that is deep blue where it is thick and glows where a lamp stands behind it.
- **People and creatures out of a script:** `orc make` gives them skin, a face, clothes, hair, a skeleton and poses. With three calls in the game their feet stay where they came down, on stairs too.
- **Less waiting:** models and sounds can load [while one plays](kit/README.md#parts-that-come-while-one-plays), in Chrome and Edge a sudden wound or frost no longer stops the picture, and long voice lines can stay packed until they are wanted.
- **[Playing together](docs/many-players.md):** up to eight friends without a server, or up to 16 with a small one of your own.
- **[Three games to play now](#the-tech-demos)** that are made with this engine: a possessed woman in one room, a pink building at the end of a night train, and a cold store for seeds deep under the snow.
- **A game in any web page,** like a picture: `<orc-scene src="game/">`, and one script for the page.

These are days old. They are tested without a graphics card, so **we don't know yet how fast most of them run on a real one, and nobody has listened to the new door sounds.** [What doesn't, yet](#what-doesnt-yet) says more.

## The tech demos
Three games that push the engine, each from another end. You can play all of them now, in a current Chrome or Edge.

<p align="center">
  <a href="docs/readme/demo-shadow.webp"><img src="docs/readme/demo-shadow.webp" width="400" alt="The title of a game. In a dim timbered room by candlelight a woman sits up in bed with open hands, and the wall behind her carries the huge shadow of something with curled horns and spread claws"></a>
  <a href="docs/readme/demo-prayer.webp"><img src="docs/readme/demo-prayer.webp" width="400" alt="The same room through the player's eyes: a burning candle in one hand, a cross in the other, the woman in her bed ahead, and the words of a Latin prayer under their notes"></a><br>
  <a href="https://vade-retro.pages.dev"><b>Play Vade Retro: Exorcismus</b></a>, on a computer
</p>

**One woman, one room,** and something in her that has to be named and driven out. She moves, struggles and speaks, and the room answers to what you do. You can play it alone or with a friend. Much of what stands under [What this fork adds](#what-this-fork-adds) was first needed here.

<p align="center">
  <a href="docs/readme/demo-street.webp"><img src="docs/readme/demo-street.webp" width="400" alt="A narrow street at night in heavy rain. Neon signs shine red and yellow on the wet asphalt, and somebody with an umbrella walks away"></a>
  <a href="docs/readme/demo-pool.webp"><img src="docs/readme/demo-pool.webp" width="400" alt="An empty swimming pool where everything is pink, with an egg-shaped chair at its deep end and a clock on the wall"></a><br>
  <a href="https://p618-prototype.pages.dev"><b>Play the P-618 prototype</b></a>, on a computer or a phone
</p>

**P-618** begins in a flat, high over a city in the rain. You go out into the street and take the train to a building where everything is one single pink and some walls turn liquid when you walk into them. You can jump, climb, lean, crouch and crawl. It brings its own painter and touch controls.

<p align="center">
  <a href="docs/readme/demo-hill.webp"><img src="docs/readme/demo-hill.webp" width="400" alt="Wide hills of snow under a blue sky. Wheel tracks lead past orange poles to a tall, narrow building in the slope with a window that glows green"></a>
  <a href="docs/readme/demo-desk.webp"><img src="docs/readme/demo-desk.webp" width="400" alt="A control room underground: a desk with a radio, a lamp and a red coat over the chair, a wall of dark monitors with a round green radar, and an electric heater that glows"></a><br>
  <a href="https://seed-vault.pages.dev"><b>Play Trodden</b></a>, on a computer; it has controls for a phone too
</p>

**Trodden** is work in a store for seeds, deep under the snow: carry cases, watch cameras and radar, find the cable that gave out, order food and open a tin. Everything is done by hand.

All three run on copies of this engine, sometimes ahead of this repo. The games themselves are not in here, and their pictures are only shown.

## One line to give your agent
In an empty folder, start your coding agent and say:

> Clone https://github.com/dnh33/bloodwick, read skills/orc-blood/SKILL.md in it, and make me a small 3D horror game: YOUR IDEA

The skill tells it to set up what is missing, to begin from a starter, and to say at the end how to play. [orcblood.dev](https://www.orcblood.dev), the original's page, has a longer prompt and a hundred examples. Its prompt names the original's address: put this one in its place.

If you make games more often, give your agent the skill for good, from the folder in which you cloned the repo:

```sh
mkdir -p ~/.claude/skills ~/.agents/skills
cp -r bloodwick/skills/orc-blood ~/.claude/skills/   # Claude Code
cp -r bloodwick/skills/orc-blood ~/.agents/skills/   # Codex, Cursor, Gemini CLI
```

## From nothing to a game
You need Linux on x86-64, a Mac with Apple silicon, or Windows 10 or 11 on x86-64. You also need Node 22 or newer, and Git.

```sh
git clone https://github.com/dnh33/bloodwick
cd bloodwick
npm install -g ./cli             # makes the command `orc`; keep this folder
orc doctor --install             # fetches 480 MB into one folder of yours, 1 GB unpacked (Windows: 950 MB, 1.2 GB)
cd ..
orc new my-game --from walk      # first person; or: --from space, --from arena
orc open my-game                 # play it in your browser, Ctrl+C ends it
```

This fork comes from this repo only, not from npm: `npm install -g ./cli` just puts the command on your own computer. If npm may not write there (EACCES), leave that line out and write `node bloodwick/cli/orc.mjs` wherever it says `orc`, or `node cli/orc.mjs` inside the repo. If PowerShell says that running scripts is disabled, write `orc.cmd` instead of `orc`.

`orc doctor --install` also tries everything once. If something is missing, it says what, and the command that brings it. To play you need a browser with WebGPU, such as a current Chrome or Edge. The original's authors also ran Slipstream in Safari 26.5 on a Mac; Firefox is untried. Without WebGPU the page says what to do.

Then start your agent in `my-game` and tell it what the game should become. It finds its rules in `AGENTS.md` there.

If you have the original installed too, the command `orc` belongs to the one that you installed last. A game keeps the engine it was made with. For a newer one, run `git pull` in `bloodwick`, then `orc upgrade` in the game's folder. [CHANGELOG.md](CHANGELOG.md) says what changed.

## What this fork adds
Compared with the original as of its commit [3916e9b](https://github.com/TheOrcDev/orc-blood/commit/3916e9b). [kit/README.md](kit/README.md) shows how it is used, and [CHANGELOG.md](CHANGELOG.md) says under "Breaks" what looks or works differently in a game that already exists.

**Characters and animation**

| | |
|---|---|
| `bones`, `sways` | A game poses a skeleton itself, joint by joint. Loose hair and cloth move by themselves |
| `bends`, `shape`, `blinks` | Faces: an expression, a mouth that follows a voice, eyes that blink by themselves |
| `creases`, `flush`, `kit.face` | Skin that folds where a face moves, blushes and goes pale. One side can come late, and a smile can stay too long |
| `eyeball`, `kit.gaze`, `kit.pupil` | An eye with depth, a wet film and the shade of its lids. It holds and jumps as a living one does, and the game can narrow and widen its pupil |
| `skin`, `wax`, `hair` | In a material's name: light goes into skin and wax, and runs along strands of hair |
| `stride`, `stands`, `ground` | Feet stay where they came down. Soles lie on steps and slopes |
| `orc bones`, `kit.first_limb` | The rules know where each joint is, and which limb a blow meets first |
| `mark`, `comes_off` | Wounds that go along with the skin, spread and dry, and limbs that can be cut off. `p.less_gore` leaves out blood and cuts |
| `kit.spring` | A head, a hand or a camera follows its goal with weight, and never jumps |
| Clear in motion | Figures, faces and cloth keep their edges while they move |

**Playing**

| | |
|---|---|
| `kit.Player` | First person in one part: mouse, walking, running, jumping, crouching, leaning and the camera. `orc check` measures that up is up |
| `kit.hinge_door`, `kit.gate`, `kit.pull_drawer` | Doors, a heavy door with bar, bolts and key, and drawers, all moved by hand |
| `kit.ways`, `kit.herd` | Creatures find their way round tables, up ramps and through doors, and don't stand in each other |
| `kit.jumper` | Small fast ones that leap onto walls, people and the camera, and hold on |
| `kit.gun`, `kit.Impact` | A gun with pellets, kick, shells and loading, and hits that one feels |
| `.saves` | A game goes on where it was left, in the same browser or by a link |
| `kit.Lessons` | A quick tutorial inside the game: each thing done once, and help for whoever is stuck |
| [Together](docs/many-players.md) | Up to eight over the internet without a server: one hosts in the browser, and when the host goes, another's machine goes on. Up to 16 with a small server of your own. `orc open --together` tries it in several windows |
| Gamepad, keys, comfort | In the settings of every game: a gamepad, other keys, larger words, less motion, how fast and which way round the view turns |
| On a phone | Every game plays with two thumbs on a phone held sideways, without a line for it. `orc see --phone` shows it |

**Rooms and light**

| | |
|---|---|
| `p.flame`, `casts` | Lamps that throw soft shadows, three at once on high and four at most, figures too with `p.figures_by_flame = true`. `casts` gives simpler ones for up to twelve lamps more |
| `p.fire`, `p.smoke`, `p.fog` | Flames with depth, from a candle to a hall that burns, and smoke and fog that flames light from their own side |
| `p.air` | Dust in the air that shows light around lamps and as shafts of the sun |
| `p.room` | A closed room: walls give light back, and smooth things mirror the room and what stands in it |
| `p.polish` | A floor that mirrors what stands on it, with puddles and damp stone by `wet` |
| `kit.stream`, `kit.ICE`, `clear` | Running water, blue ice, and water or ice that one looks through |
| `kit.liquid` | A basin or a dark wall that ripples, and gives way under a hand |
| `p.mark`, `frost`, `coat` | Blood, soot, scratches and writing that stay, ice crystals that grow, and a wet or lacquered layer |
| `kit.ground` | Snow or sand that keeps footprints and digging |
| `.covering`, `surface` | Your own pictures of wood, tiles or cloth at their true size, or a surface in your own shader text |
| `p.closeup`, `p.sun_closeup`, `p.touch` | Fine shadows on a face, a hand or a product, and small ones where things touch |
| `unseen`, `p.shades`, `stops_sun` | Shadows of somebody who isn't seen, and walls that only the sun notices |
| `p.sign`, `.views` | Writing in the world that only a candle shows, and small pictures through a second camera, for monitors |

**Sound**

| | |
|---|---|
| `.echo` | A room answers, by its size and walls, and the echo changes as you walk into the next one |
| `kit.rooms`, `hears` | Sound from room to room: from the last doorway, duller with each shut door between |
| `behind`, `open`, `s.follow` | A sound behind a wall gets dull, and under water everything does. One that already plays can move |
| `kit.gun_voice`, `kit.fear`, `kit.restless` | Parts for a gun that is heard in all its parts, a heartbeat of fear, and creatures that are never quite silent |
| `.channel`, `s.mix` | Music and what is around sink while somebody speaks, and a voice is never cut off |
| `.cut`, `.preload`, `.packed` | Many short sounds in one file, one that is there from the first second, and long lines unpacked only when wanted |

**Picture and film**

| | |
|---|---|
| `p.film` | The picture developed as film: tone curve, grain, tint, stray light in the glass |
| `focus`, `open`, `shutter` | A lens: what is nearer or farther goes soft, and what moves is drawn out |
| `kit.scene`, `kit.Shot` | A short scene told in shots, with cuts, lenses, a pulled focus and a camera held by hand. A player can skip it |
| `orc see --film --sound` | A film of your game with everything it asks to be heard |
| `p.effort`, `p.sharp`, `p.cut` | How much work goes into a picture, how large its light is worked out, and where it begins anew |

**Making models**

| | |
|---|---|
| `orc make` | A model, or a surface that repeats without a seam, out of a short script: cut, turned, forged or carved, then worn, dirtied, rusted or painted. No Blender, no Python and no compiler to install. A script gets no files, no network and no other programs |
| `human`, `skeleton` | People of any build and creatures on two legs, with skin, face, clothes, hair, joints and poses. `orc bend` shows where skin tears |
| `orc judge` | Sets a model beside a photo of a real one and the best there is, in your game's own light, and lets a second Claude name what is weakest. `orc model` and `orc make` fail lazy ones, and `orc publish` stops a new game whose models weren't judged |

<p align="center">
  <img src="docs/readme/made.webp" width="640" alt="Night. A weathered stone cross with moss on its foot and an iron band, lit by an iron lantern with a red candle that stands before it">
</p>

Tell your coding agent what you want, as in "make me a brass lantern, old and dented". It reads the guide, writes the script, looks at the pictures from all sides and makes it better. The agent has to be one that can run commands and see pictures. You can write a script yourself just as well.

The cross and the lantern are two scripts of about 40 and 25 lines, drawn by this engine: [wayside-cross.py](docs/examples/wayside-cross.py), and the lantern in [docs/models.md](docs/models.md). Making one takes from half a minute to two without a graphics card.

**On a web page**

| | |
|---|---|
| `<orc-scene src="game/">` | Puts a game into any web page, like a picture, once the page has loaded `embed.js`, which `orc publish` lays beside the game. It loads when a visitor comes near, rests out of sight, and several share a page |
| `.number`, `.choice`, `.color` | The page sets what the game names, such as the width of a door or a fabric. Other names, other sites and values out of range don't get in |
| A page of its own | A game can bring its own page for words, menus, pause and touch |

**Loading and speed**

| | |
|---|---|
| `.later`, `.place` | Parts of a game that load while one plays, and places got ready behind the loading page |
| Sudden effects | In Chrome and Edge a first wound, frost or a wet layer appears a moment later and no longer stops the picture. Mirrors, hair, clear water and some effects together still do |
| A logo that fills | While a game loads, colour rises through its name or its own logo, as far as it has really got |
| `orc publish` | Packs models and sounds for a smaller download, and the page restores them to the byte |
| P and F9, `orc speed` | How fast a game runs, and what each part of a picture costs on your computer |
| `orc check` | Also reads the shaders for maths that an iPhone may work out differently, and says where code is hard to follow |

## Where it is going
Everything here is a plan, without dates. Some of it already runs in the first tech demo, such as [the shadow with horns](docs/readme/demo-shadow.webp), but no other game can use it yet.

| | |
|---|---|
| The mind | One dial for fear, fever and trance. Shadows have a will of their own, walls breathe, flames burn into your sight and drift, one figure falls out of step with time, stains gather into a face at the edge of sight. Players can turn each of these down |
| The room | Stains on walls and frost that spread by themselves, without the game counting. Lamps light drips, ash and flies. Figures show in mirrors on the wall |
| Figures | Hands that reach for things and hold on to them, and bodies that lean into a turn |
| For makers | A haunted room to begin from, and a way to look at one effect alone |
| A full engine | Chains, things that fall, stack and break, and something that hunts you through many rooms by sight and hearing |

## What comes from the original
The rest, and that is most of it: the command `orc`, the ground the kit stands on, the starters Slipstream and Sun Court, the way games are tested by playing them, the sculptor, the guide to looks, stone, leaves and mist. That work is by OrcDev and those who help there. For the engine as they mean it, and for its news, go to [the original](https://github.com/TheOrcDev/orc-blood).

A fault that also happens there is best reported there. What concerns anything listed above belongs here.

## What works
| `orc` | What it does |
|---|---|
| `new` | Begins a game from a starter: `space` is Slipstream, `arena` is Sun Court, `walk` is Cellar Lights, seen out of one's own eyes |
| `check` | Types, files, shaders, sounds, unit tests, and every play that passed once. Says what to do about each mistake, and what it did not check |
| `see` | A picture, a strip of pictures or a film, without a window or a graphics card |
| `play` | Plays written input, the same every time, and says whether what you expect came true |
| `sound` | Makes a game's sounds and measures them: silent, clipped, a tick, a beep. With a sound's name also a picture of it, and a `.wav` for a person to listen to |
| `open` | The game in your own browser, built again when a file changes |
| `make` | Makes a model or a figure out of a short script, without Blender, and shows it from eight sides |
| `speed` | Pictures a second on this computer's own graphics card, at chosen moments of a play, and how much of the processor the game takes. It uses the card fully, so an agent asks you first |
| `model` | Measures a `.glb` model or figure, finds its faults, and shows it from eight sides, and a figure's clips moment by moment |
| `judge` | Sets a model beside a photo of a real one and the best there is, in the game's own light. With `--ask` a second Claude names its three weakest things |
| `bend` | Turns every joint of a figure as far as it goes and shows where its skin tears |
| `bones` | Writes a figure's joints and clips into the game's code, so that its rules know where a hand is and which limb a blow meets |
| `upgrade` | Brings a newer engine into a game: shows first what would change, then checks and goes back if it fails |
| `publish` | The finished game as a plain folder with its licences. Asks whose each model, picture, sound and font is. You put it online yourself |
| `doctor` | What is missing on this computer, and brings it. How much disk the builds take, and clears it |
| `blood` | The guide to the language, for your agent |

Games have models, figures that move by the clips in their file, light and shadows, sounds, text and bars on the screen, walking and jumping, a camera that follows, and simple solids to bump into. The kit makes fourteen sounds by numbers, and a game can bring files of its own, `.wav` or `.mp3`, also for music. All three starters have sounds, two have music, and M mutes them. `orc help` says more about each command.

## What doesn't, yet
- **Speed is hardly measured.** Our tests draw in software and say nothing about it. That holds for nearly everything that this fork adds, the newest parts above all. Shadows of flames, rooms and film cost a graphics card more than the original's plain light: press F9 to see how much on yours, or open a game with `?level=low`.
- **Nobody has heard the newest sounds.** The steel door's, and what comes through a shut door, were only tried by tests and measurements.
- **Running water is made for 1.5 m and further.** Closer, its foam looks painted. It doesn't rise, and doesn't answer whoever wades in it.
- **People are not finished.** Those of `orc make` blink, look and open their mouth, but show no feeling yet, and have no teeth or tongue. Their clothes have few folds and don't swing by themselves, and their hair is coarse close up. There are no children and no animals on four legs.
- **Playing together was tried on one computer only,** with a made-up bad network, not yet between two homes. Without a server, some mobile, school and company networks won't let players reach each other.
- **The engine's own controls for two thumbs and the gamepad were tried in simulation only,** not yet on a real phone or with a real pad. Safari on an iPhone and Firefox are untried.
- **We test this fork on Linux only.** The original has been tried on one Mac with an M4 and on one Windows computer.
- **At most four flames throw soft shadows at once.** Up to twelve lamps more can throw simpler ones, with an edge that is the same everywhere.
- **How far an agent gets alone, from one sentence to a good game, isn't shown yet.**
- **No starter is a horror game.** Cellar Lights comes nearest: a dark cellar in the first person, and a lantern that burns down. Your agent has to bring the horror itself.
- The kit has no open landscape, and nothing that falls and stacks.
- Everything may still change, and Blood itself is young.

## Where to read on
- [docs/first-page.md](docs/first-page.md): what can't be guessed, such as which way is up and ahead
- [docs/blood.md](docs/blood.md): the language, for those who know Rust or TypeScript
- [kit/README.md](kit/README.md): what games are made of, with a whole small game as an example
- [docs/many-players.md](docs/many-players.md): up to eight people in one game without a server, up to 16 with one
- [docs/AGENTS.template.md](docs/AGENTS.template.md): the rules that every new game brings along for its agent
- [cli/README.md](cli/README.md): the command itself
- [AGENTS.md](AGENTS.md): for those who want to change the engine

## Licence
As the original: [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), as you like. You can sell your game and keep it closed. Parts taken from others keep their own licence: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). The six pictures of the three tech demos on this page are under neither licence. Who made the pictures: [docs/readme/CREDITS.md](docs/readme/CREDITS.md).

What you contribute is under both licences too, unless you say otherwise.
