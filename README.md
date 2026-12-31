<p align="center">
  <img src="docs/readme/bloodwick.webp" width="838" alt="Bloodwick, a fork of Orc Blood: the name in red and bone, its letter i a burning candle, and a pale face under a hood of red wax that looks into the flame">
</p>

<h3 align="center">In the making: a new kind of horror engine<br>for game developers in the age of AI agents.<br>A fork of ORC BLOOD.</h3>

<p align="center">
  <a href="#from-nothing-to-a-game">Start</a> ·
  <a href="#what-this-fork-adds">What this fork adds</a> ·
  <a href="#where-it-is-going">Where it is going</a> ·
  <a href="#what-comes-from-the-original">What comes from the original</a> ·
  <a href="#what-doesnt-yet">Limits</a> ·
  <a href="#licence">Licence</a>
</p>

You say what should happen in the dark. Your coding agent writes the game, looks at pictures of it, plays it and checks it, all from files and with one command, `orc`.

The horror we are after happens in the player's head: walls that breathe while you stare at them, a figure you only ever see from the corner of your eye. The look follows the story, closer to a painting than to a photograph.

**None of those mind effects is in here yet.** What works today is the room they will happen in: candles that throw shadows, faces that move, skin that lets light in, smoke that a lamp shows, and a picture developed as film. [What this fork adds](#what-this-fork-adds) lists it, and [Where it is going](#where-it-is-going) says what is still missing. Other small 3D games work too.

Bloodwick is dnh33's fork of [ORC BLOOD](https://github.com/TheOrcDev/orc-blood) by [OrcDev](https://github.com/TheOrcDev), and not the official engine. It is written in [Blood](https://blood-lang.org/), as the original is. It takes in the original's changes, and what is useful to everyone is meant to go back there. The original is experimental, and so is this. The command and the folders keep their names, so guides for ORC BLOOD hold here too.

## The tech demos
<p align="center">
  <a href="docs/readme/demo-shadow.webp"><img src="docs/readme/demo-shadow.webp" width="400" alt="A dim timbered room by candlelight. A woman sits up in bed, and the shadow behind her on the wall has the wings and beak of a huge crow. The player holds a candle and a cross"></a>
  <a href="docs/readme/demo-lobby.webp"><img src="docs/readme/demo-lobby.webp" width="400" alt="The lobby, where everything is pink. Two open doors lead to a red stair with five steps up"></a><br>
  <a href="docs/readme/demo-cross.webp"><img src="docs/readme/demo-cross.webp" width="400" alt="The player holds a small cross out towards the woman in the bed. Sparks fly from it, and its light falls on her face, the linen and the striped blanket"></a>
  <a href="docs/readme/demo-egg.webp"><img src="docs/readme/demo-egg.webp" width="400" alt="Seen from inside the egg-shaped chair: its dark pink rim frames the sloping floor of the empty pool"></a>
</p>
<p align="center">
  Left: <a href="https://vade-retro.pages.dev"><b>Play Vade Retro: Exorcismus</b></a> in a current Chrome or Edge, on a computer.<br>
  Right: <a href="https://p618-prototype.pages.dev"><b>Play the P-618 prototype</b></a> in the same browsers, on a computer or a phone.
</p>

They are where we push the engine, from two ends. **The first** is one woman who moves, struggles and speaks, in one room that answers to what you do. Most of what stands under [What this fork adds](#what-this-fork-adds) was first needed there. **P-618** is two empty rooms in one single pink, where some walls turn liquid when you walk into them. It brings its own painter and touch controls. Both run on copies of this engine, and the first one's is sometimes ahead of this repo. The games themselves are not in here, and their pictures are only shown.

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
orc new my-game --from space     # or: --from arena, --from walk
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
| `bones` | A game made with the kit poses a skeleton itself, joint by joint |
| `bends` | It also changes faces, by a model's first eight shape keys: a mouth that opens, a brow, an eyelid |
| `sways` | Loose hair and cloth move by themselves |
| `shape`, `blinks` | Whole figures (`p.actor`) have faces: an expression, a mouth that follows a voice, eyes that blink by themselves |
| `orc bones`, `kit.first_limb` | The rules know where each joint is, and which limb a blow meets first and how far along it |
| `kit.spring` | A head, a hand or a camera follows its goal with weight, and never jumps |
| Clear in motion | Figures, changing faces and swaying cloth keep their edges while they move, where they smeared before |
| `skin`, `wax`, `hair` | In a material's name: light goes into skin and wax, and runs along strands of hair. Ribbons as thin as hair don't shimmer |
| `creases`, `flush`, `kit.face` | Skin that folds where a face moves, blushes and goes pale. One side can come a little late, and a smile can stay too long |
| `eyeball`, `kit.gaze` | An eye with depth, a wet film and the shade of its lids, that holds and jumps as a living one does |

The original's own [figure package](figure/README.md) can turn joints and change faces too, for a game that brings its own drawing. Here the kit does it, with its light and shadows.

**Rooms and light**

| | |
|---|---|
| `p.flame` | Lamps that throw soft shadows, three at once on high and four at most. Figures too, with `p.figures_by_flame = true` |
| `casts` | On a `kit.Lamp`: simpler shadows for up to twelve lamps more, drawn again only where something moves |
| `.every_lamp()` | A room with a hundred lamps or candles where every one of them lights, and none goes out as you turn |
| `p.fire` | A flame with depth, from a candle to a hall that burns. A polished floor shows it too |
| `p.closeup` | Fine shadows on one place, such as a face or a hand |
| `p.sun_closeup` | The same in sunlight: a shadow as fine as 1 mm on one product, sharp where it stands and softer farther away |
| `unseen`, `p.shades` | The shadow of somebody who isn't seen, such as the player's own body, on every level |
| `stops_sun` | Walls and ceilings that nobody sees, so that a room one looks into from outside gets its sun through the windows only |
| `.covering` | A game's own pictures of wood, tiles or cloth on boxes and its own shapes, at their true size |
| `p.room` | A closed room: walls give light back, and smooth things mirror the room and what stands in it |
| `p.sign` | Writing in the world: ink on a wall that only the candle shows, or a gauge that shines |
| `p.air` | Smoke and dust that light shows in, around lamps and as shafts of the sun |
| `p.polish` | A polished floor mirrors what stands on it, softer the rougher it is. With `wet` there are puddles and damp stone on it |
| `p.touch` | Small shadows where things touch, so that a finger or a book doesn't seem to float |
| `p.mark` | Blood, soot, scratches and writing that stay on walls, cloth and floors, wet or dry |
| `coat` | A clear layer over a thing: wet stone, lacquer, sweat on skin |
| `smooth` | A perfectly even surface, for a product or a clean studio, without the wear that everything else gets |
| `p.true_shine` | Rough metal keeps all its light, and fine relief doesn't sparkle |
| `kit.liquid` | A basin or a dark wall that ripples, and gives way under a hand |

**Sound**

| | |
|---|---|
| `.echo` | A room answers: its echo is worked out from its size and walls, and changes as you walk into the next one |
| `behind`, `open` | A sound behind a wall gets dull, and under water everything does |
| `.cut` | Many short sounds in one file, such as the steps of one real walk |
| `.channel`, `s.mix` | Music and what is around sink while somebody speaks, and a voice is never cut off |
| `orc see --film --sound` | A film with everything the game asks to be heard, rooms and walls included |
| `.preload` | A sound that has to be there in the first second comes with the loading page |
| A logo that fills | While a game loads, colour rises through its name or its own logo, as far as it has really got |

**Teaching the player**

| | |
|---|---|
| `kit.Lessons` | A quick tutorial inside the game: each thing done once, with progress, skipping, and help for whoever is stuck |

**On a web page**

| | |
|---|---|
| `<orc-scene src="game/">` | One line puts a game into any web page, like a picture. It loads when a visitor comes near, rests out of sight, and several share a page |
| `.number`, `.choice`, `.color` | A page around the running game sets what the game names, such as the width of a door or a fabric. Other names, other sites and values out of range don't get in |

**Picture and film**

| | |
|---|---|
| `p.film` | The picture developed as film: tone curve, grain, tint, stray light in the glass |
| `focus`, `open`, `shutter` | A lens: what is nearer or farther goes soft, and what moves is drawn out |
| Settling | Each picture builds on those before it, for calmer edges and light. `p.cut` begins anew |
| `p.effort`, `p.sharp` | How much work goes into a picture, and how large its light is worked out |
| `kit.scene`, `kit.Shot` | A short scene told in shots with cuts, lenses and cues, that a player can skip and that ends in the player's own view |

**Making models**

| | |
|---|---|
| `orc make` | A model or a surface that repeats without a seam, out of a short script: parts that are cut, turned, forged or carved, each worn, dirtied and rusted, or painted with a picture, in a file that is ready for a game. No Blender, no Python and no compiler to install |
| `orc judge` | Sets a model beside a photo of a real one and the best there is, in your game's own light, and lets a second Claude name what is weakest. `orc model` and `orc publish` refuse lazy ones |
| `orc bench` | Say or type what you want and watch it grow in your browser. It asks Claude through your own Claude Code, with your own account; nothing comes with the engine but the page |
| Fine detail | Cracks, pits, chisel marks, hammered metal, weave and grain, baked into the pictures. They cost no triangles |
| Figures | Joints and movements stand in the same script, for beings of stone, clay or metal |
| Shut in | A script gets no files, no network and no other programs |

<p align="center">
  <img src="docs/readme/made.webp" width="640" alt="Night. A weathered stone cross with moss on its foot and an iron band, lit by an iron lantern with a red candle that stands before it">
</p>

Tell your coding agent what you want, as in "make me a brass lantern, old and dented". It reads the guide, writes the script, looks at the pictures from all sides and makes it better. The agent has to be one that can run commands and see pictures. You can write a script yourself just as well.

The cross and the lantern are two scripts of about 40 and 25 lines, drawn by this engine: [wayside-cross.py](docs/examples/wayside-cross.py), and the lantern in [docs/models.md](docs/models.md). The guide has a figure that moves, too. Making one takes from half a minute to two without a graphics card. People and creatures that walk on two legs come with skin, a face, clothes, hair, a skeleton and poses.

**Loading and speed**

| | |
|---|---|
| `orc publish` | Packs models and sounds for a smaller download, and the page restores them to the byte |
| Models | A picture that several models share is loaded once, and many large pictures no longer end a game while it loads |
| Drawing | Large meshes are drawn in patches, and what the camera can't see is left out |
| `orc check` | Also reads the shaders for maths that an iPhone may work out differently |
| On a phone | Every game plays with two thumbs on a phone held sideways, without a line for it: a stick, buttons, pause, words that say "Tap", and a card that asks to turn the phone |
| Gamepad and keys | A gamepad works in every game by itself, slow walking on the stick too. F1 lets the player change each key, and the words on the screen follow |
| Comfort | Larger words, a dark ground behind them and less motion, and how fast and which way round the view turns, in the settings of every game |
| Friends | Up to eight play one game over the internet without a server: one hosts in the browser, and the others come in by a text that they copy. When the host goes, somebody else's machine goes on |
| First person | One part for mouse, walking, running, jumping, crouching and camera, without a step's delay, a starter that begins with it, and `orc check` measures that up is up |
| A page of its own | A game can bring its own page for words, menus, pause and touch, and lighter files for phones |
| P and F9 | How fast a game runs, and what each part of a picture costs on your computer |

## Where it is going
Everything here is a plan, without dates. Some of it already runs in the first tech demo, such as the shadow with wings in the first picture, but no other game can use it yet.

| | |
|---|---|
| The mind | One dial for fear, fever and trance. Shadows have a will of their own, walls breathe, flames burn into your sight and drift, one figure falls out of step with time, stains gather into a face at the edge of sight. Players can turn each of these down |
| The room | Blood, soot and frost spread, and blood stays on whoever moves. Lamps light drips, ash and flies. Figures show in mirrors |
| For makers | A haunted room to begin from, and a way to look at one effect alone |
| A full engine | Doors, chains, things that fall and break, many rooms, and something that hunts you through them |

## What comes from the original
The rest, and that is most of it: the command `orc`, the kit, the starters Slipstream and Sun Court, the way games are tested by playing them, the sculptor, the guide to looks, stone, leaves and mist. That work is by OrcDev and those who help there. For the engine as they mean it, and for its news, go to [the original](https://github.com/TheOrcDev/orc-blood).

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
| `bench` | For a person: say or type what you want, and a model grows in your browser |
| `speed` | Pictures a second on this computer's own graphics card, at chosen moments of a play, and how much of the processor the game takes. It uses the card fully, so an agent asks you first |
| `model` | Measures a `.glb` model or figure, finds its faults, and shows it from eight sides, and a figure's clips moment by moment |
| `bend` | Turns every joint of a figure as far as it goes and shows where its skin tears |
| `bones` | Writes a figure's joints and clips into the game's code, so that its rules know where a hand is and which limb a blow meets |
| `upgrade` | Brings a newer engine into a game: shows first what would change, then checks and goes back if it fails |
| `publish` | The finished game as a plain folder with its licences. Asks whose each model, picture, sound and font is. You put it online yourself |
| `doctor` | What is missing on this computer, and brings it. How much disk the builds take, and clears it |
| `blood` | The guide to the language, for your agent |

Games have models, figures that move by the clips in their file, light and shadows, sounds, text and bars on the screen, walking and jumping, a camera that follows, and simple solids to bump into. The kit makes fourteen sounds by numbers, and a game can bring files of its own, `.wav` or `.mp3`, also for music. Both starters have sounds and music, and M mutes them. `orc help` says more about each command.

## What doesn't, yet
- **Speed is hardly measured.** Our tests draw in software and say nothing about it, and `orc speed`, which measures on a real card, is new here. Shadows of flames, rooms and film cost a graphics card more than the original's plain light: press F9 to see how much on yours, or open a game with `?level=low`.
- **The polished floor, the liquid, small shadows, the clear layer and the check for iPhones are new.** They haven't run on a real graphics card or an iPhone yet.
- **The controls for two thumbs are new.** Both starters were played through by them in a simulated phone, not yet on a real one.
- **We test this fork on Linux only.** The original has been tried on one Mac with an M4 and on one Windows computer, and we take over its changes for both.
- **At most four flames throw soft shadows at once.** Up to twelve lamps more can throw simpler ones, with an edge that is the same everywhere.
- **How far an agent gets alone, from one sentence to a good game, isn't shown yet.**
- **Neither starter is a horror game.** One is a space flight, the other a sunny court. For now your agent has to build the haunted house itself.
- There is no open landscape, and nothing that falls and stacks.
- Everything may still change, and Blood itself is young.

## Where to read on
- [docs/first-page.md](docs/first-page.md): what can't be guessed, such as which way is up and ahead
- [docs/blood.md](docs/blood.md): the language, for those who know Rust or TypeScript
- [kit/README.md](kit/README.md): what games are made of, with a whole small game as an example
- [docs/many-players.md](docs/many-players.md): up to 16 people in one game, on one computer so far
- [docs/AGENTS.template.md](docs/AGENTS.template.md): the rules that every new game brings along for its agent
- [cli/README.md](cli/README.md): the command itself
- [AGENTS.md](AGENTS.md): for those who want to change the engine

## Licence
As the original: [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), as you like. You can sell your game and keep it closed. Parts taken from others keep their own licence: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). The four pictures of the two tech demos on this page are under neither licence. Who made the pictures: [docs/readme/CREDITS.md](docs/readme/CREDITS.md).

What you contribute is under both licences too, unless you say otherwise.
