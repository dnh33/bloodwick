# Many players in one game

Up to 16 people, or fewer with the game itself on the other seats, in one place for a while. It works on one computer so far; a server for the internet is not built yet, and what it needs stands at the end.

## How it works
Every machine plays the **whole game**. Only what is pressed travels: a **timekeeper** gathers it, closes sixty steps a second, and gives everybody the same list. The same list gives the same game, to the bit, so nothing in the world has to be sent, and a crowd of creatures costs no more than an empty room. Each machine plays a little ahead, so that its own player's presses show at once, and mends what it guessed wrong of the others.

From this follow the two rules of a game for many:

- **No step may ask who looks.** Whose eyes one sees through is only for the picture, the numbers and the sounds.
- **The timekeeper knows nothing of the game.** It can't say who won; the game says it, on all machines alike.

## The game
1. Say how many: `.seats(4)` in `about`.
2. `fn seats(mut g, many)` makes a player for each seat. `fn step_all(mut g, all, mut s)` takes the place of `step`: `all.there(k)` says whether somebody sits on seat k, and `all.at(k)` what they press. On an empty seat the game plays by itself, or leaves it empty: that is the game's own choice, and it may change with every step.
3. `fn seen_by(g, seat)` gives the game as the player on that seat has it, for `draw`, `numbers` and `auto`.
4. `game/web.blood` exports `orc_many`, `orc_seat`, `orc_tell`, `orc_whole` and `orc_from`. A new game has them.

The code for it stands in [kit/README.md](../kit/README.md), "Many players". [Grey Four](examples/grey-four.blood) is a whole game to copy from: a room, four places, and the game on each that is free.

## Whoever comes later
A game that has gone on for an hour is no good if one has to play that hour first. So the game gives itself as bytes: `@derive(bind.Pack)` before `Play` and each struct and enum in it, and

```
fn whole(g: Self) -> Vec<u8> { kit.packed(g) }
fn from_whole(bytes: [u8]) -> Option<Self> { kit.unpacked<Play>(bytes) }
```
Every thirty seconds the timekeeper takes the whole game from two machines that agree with more than half of all, and whoever comes begins there and plays the presses since. A machine that went apart gets the right game the same way. Whoever is alone at that moment is believed alone, also when the other one is only loading the page again, and more than half of the players together could still pass on a false game: it is made for friends, not for a contest with prizes. The game has to fit in a megabyte: what never changes, such as the level, is better a function than a field. Keep no number in it that is none (0 divided by 0): two kinds of computer may write that differently, and then their bytes differ though the game is the same.

Measured with Grey Four over a line on one computer, from opening the line to being in the game:

| The game has gone on for | With `whole` | Without, all played from the beginning |
|---|---|---|
| 10 minutes | 0.06 to 0.09 s | 1.1 to 1.3 s |
| 30 minutes | 0.05 to 0.08 s | 3.2 to 3.4 s |

Its whole game is 2.5 kB, and is made in about 0.1 ms. A bigger game takes longer for each step played, on the way to the present: at most 35 seconds of them. On a real line the way there and back comes on top.

## Try it
```sh
orc open --together
```
Open the address in several windows. Each has a seat. One that closes leaves its seat to the game, and one that is loaded again gets its own seat back. A change to the game's files begins a new game for all. Only this computer gets in.

## Messages from the house
A game for many often stands in something larger: a building with a lift, a lobby, a place that opens and closes. The program that runs the timekeeper can say things to the game, and all machines get them in the same step:

```js
keeper.tells('lift 3');       // up to 1024 bytes; false when it was too much at once
```
```
for word in all.told() { if word == "lift 3" { g.lift = 3 } }      // in step_all
```
No player can send such a message, and what the game doesn't know it passes over. For the other way, from the game to the house, there is nothing yet: a player's own page can read the game's `numbers`, but one page alone may be wrong or lie.

## A timekeeper in a program of your own
```js
import { room } from '../bloodwick/cli/lib/room.mjs';   // in your copy of this repo: a game's own folder doesn't hold it

const here = await room({ seed: 7, many: 8 }, 8130);    // on 127.0.0.1 alone
here.keeper.tells('open');
// here.url is the address for the pages; here.keeper.guests.size says how many are there; here.close() ends it
```
Without `build` the first page that comes says which game it is, and a page with another version is refused. The seed makes the game; take a new one for each game, and tell nobody before it begins.

## Your own page
`live({ many, .. })` gives your page all it needs; the line between the two is yours, a WebSocket or anything else on which all comes in its order:

```js
const line = new WebSocket(address);
line.binaryType = 'arraybuffer';
let game;
line.onopen = () => { game = many.begin({ who, send: (b) => line.send(b), say }); };
line.onmessage = ({ data }) => game.receive(new Uint8Array(data));
line.onclose = () => many.left();                       // the game goes on, by itself on the other seats
```
- `who` is a secret of this player, a random text of at most 64 bytes: whoever comes with it again gets the same seat. Keep it to yourself, and don't leave it where a copied window finds it.
- `say('ready', seat)`: one is in. `say('no', why)`: one isn't, or no longer; show it. `say('apart', step)`: this machine had another game than most.

The server of `orc open --together` lets in only its own pages, so a page of yours is best opened from it.

## What it can't do yet
- **The internet.** `cli/lib/timekeeper.mjs` has no clock and no connection in it, so any server can run it: call `comes` for each connection, `receive` for each message, `advance` with the seconds that went by, some sixty times a second, and `tells`. `cli/lib/room.mjs` is that for this computer, and shows what a server has to refuse. Who may come in at all is the server's to say.
- **More than 16 in one game.** More people are more games side by side, each with a timekeeper.
- **Hide something.** Every machine has the whole game, so whoever looks into theirs can see all of it.

The exact form of it all stands in [cli/CONTRACT.md](../cli/CONTRACT.md), "Many players".
